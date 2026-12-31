import {createGroupStickersController, extractStickerSetShortName} from '@components/vueTabs/groupStickersModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

function eventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name, listener) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch(name, value) {
      listeners.get(name)?.(value);
    }
  };
}

function stickerSet(id, emojis = false, shortName = `pack_${id}`) {
  return {
    _: 'stickerSet',
    id,
    access_hash: 1,
    title: `Pack ${id}`,
    short_name: shortName,
    count: 3,
    hash: 1,
    pFlags: emojis ? {emojis: true} : {}
  };
}

function channel(level) {
  return {
    _: 'channel',
    id: 10,
    access_hash: 1,
    title: 'Group',
    date: 1,
    pFlags: {megagroup: true},
    level
  };
}

function chatFull(set) {
  return {
    _: 'channelFull',
    id: 10,
    about: '',
    participants_count: 1,
    admins_count: 1,
    kicked_count: 0,
    banned_count: 0,
    online_count: 0,
    read_inbox_max_id: 0,
    read_outbox_max_id: 0,
    unread_count: 0,
    exported_invite: undefined,
    bot_info: [],
    migrated_from_chat_id: undefined,
    migrated_from_max_id: undefined,
    stickerset: set,
    emojiset: set
  };
}

function setupBackend(overrides = {}) {
  const set = stickerSet(1);
  const services = {
    chats: {
      getChat: vi.fn(async() => channel(4)),
      setGroupStickerSet: vi.fn(async() => undefined),
      ...overrides.chats
    },
    profile: {
      getChatFull: vi.fn(async() => chatFull(set)),
      ...overrides.profile
    },
    stickers: {
      getAllStickers: vi.fn(async() => ({_: 'messages.allStickers', hash: 1, sets: [set]})),
      getEmojiStickers: vi.fn(async() => ({_: 'messages.allStickers', hash: 1, sets: [stickerSet(2, true)]})),
      getStickerSet: vi.fn(async() => ({set})),
      ...overrides.stickers
    },
    session: {
      getAppConfig: vi.fn(async() => ({group_emoji_stickers_level_min: 5})),
      ...overrides.session
    }
  };
  mockBackend(services);
  return services;
}

describe('groupStickersModel', () => {
  it('extracts sticker and emoji links as well as short names', () => {
    expect(extractStickerSetShortName(' https://t.me/addstickers/cats ')).toBe('cats');
    expect(extractStickerSetShortName('https://t.me/addemoji/faces')).toBe('faces');
    expect(extractStickerSetShortName('@animals_1')).toBe('animals_1');
    expect(extractStickerSetShortName('not a pack')).toBe('');
  });

  it('loads the mode-specific pack collection and filters mismatched search results', async() => {
    vi.useFakeTimers();
    const emojiSet = stickerSet(2, true, 'faces');
    const source = eventSource();
    const services = setupBackend({
      stickers: {
        getEmojiStickers: vi.fn(async() => ({_: 'messages.allStickers', hash: 1, sets: [emojiSet]})),
        getStickerSet: vi.fn(async() => ({set: stickerSet(3, false, 'faces')}))
      }
    });
    const controller = createGroupStickersController({
      payload: {chatId: 10, isEmoji: true},
      eventSource: source
    });
    await controller.load();
    expect(services.stickers.getEmojiStickers).toHaveBeenCalledOnce();
    expect(services.stickers.getAllStickers).not.toHaveBeenCalled();
    expect(controller.getSnapshot().sets).toEqual([emojiSet]);
    controller.setQuery('faces');
    await vi.advanceTimersByTimeAsync(300);
    expect(controller.getSnapshot()).toMatchObject({searchFinished: true, foundSet: undefined});
    controller.dispose();
    vi.useRealTimers();
  });

  it('tracks live service state and gates emoji packs by the current group level', async() => {
    const source = eventSource();
    let currentChat = channel(3);
    let currentFull = chatFull(stickerSet(1, true));
    const applied = vi.fn(async() => undefined);
    setupBackend({
      chats: {
        getChat: vi.fn(async() => currentChat),
        setGroupStickerSet: applied
      },
      profile: {
        getChatFull: vi.fn(async() => currentFull)
      }
    });
    const controller = createGroupStickersController({
      payload: {chatId: 10, isEmoji: true},
      eventSource: source
    });
    await controller.load();
    const nextSet = stickerSet(9, true, 'new_faces');
    expect(await controller.applySet(nextSet)).toBe('level-required');
    expect(applied).not.toHaveBeenCalled();
    currentChat = channel(6);
    currentFull = chatFull(nextSet);
    source.dispatch(BACKEND_EVENTS.CHAT_UPDATE, 10);
    source.dispatch(BACKEND_EVENTS.CHAT_FULL_UPDATE, 10);
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.getSnapshot().chat).toBe(currentChat);
    expect(controller.getSnapshot().currentSet).toBe(nextSet);
    expect(await controller.applySet(undefined)).toBe('applied');
    expect(applied).toHaveBeenCalledWith(10, undefined, true);
    controller.dispose();
    source.dispatch(BACKEND_EVENTS.CHAT_UPDATE, 10);
    expect(controller.getSnapshot().chat).toBe(currentChat);
  });

  it('preserves ready state during background reload and reload errors', async() => {
    let resolveReload;
    let rejectReload;
    let getChatCalls = 0;
    setupBackend({
      chats: {
        getChat: vi.fn(() => {
          getChatCalls++;
          if(getChatCalls === 1) return Promise.resolve(channel(4));
          if(getChatCalls === 2) {
            return new Promise((resolve) => {
              resolveReload = () => resolve(channel(5));
            });
          }
          return new Promise((_, reject) => {
            rejectReload = () => reject(new Error('reload failed'));
          });
        })
      }
    });
    const controller = createGroupStickersController({
      payload: {chatId: 10, isEmoji: false}
    });
    expect(await controller.load()).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});

    const reloadPromise = controller.load();
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
    resolveReload();
    expect(await reloadPromise).toBe(true);
    expect(controller.getSnapshot().chat.level).toBe(5);

    const failingReload = controller.load();
    rejectReload();
    expect(await failingReload).toBe(false);
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
    expect(controller.getSnapshot().error).toBeInstanceOf(Error);
    controller.dispose();
  });
});
