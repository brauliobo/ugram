import type {Chat, ChatFull, StickerSet} from '@layer';
import {
  createGroupStickersController,
  extractStickerSetShortName,
  type GroupStickersManagers
} from '@components/vueTabs/groupStickersModel';

function eventSource() {
  const listeners = new Map<string, (value: unknown) => void>();
  return {
    addEventListener(name: string, listener: (value: unknown) => void) {
      listeners.set(name, listener);
    },
    removeEventListener(name: string, listener: (value: unknown) => void) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch(name: string, value: unknown) {
      listeners.get(name)?.(value);
    }
  };
}

function stickerSet(id: number, emojis = false, shortName = `pack_${id}`): StickerSet.stickerSet {
  return {
    _: 'stickerSet',
    id,
    access_hash: 1,
    title: `Pack ${id}`,
    short_name: shortName,
    count: 3,
    hash: 1,
    pFlags: emojis ? {emojis: true} : {}
  } as StickerSet.stickerSet;
}

function channel(level: number): Chat.channel {
  return {
    _: 'channel',
    id: 10,
    access_hash: 1,
    title: 'Group',
    date: 1,
    pFlags: {megagroup: true},
    level
  } as Chat.channel;
}

function chatFull(set: StickerSet.stickerSet | undefined): ChatFull.channelFull {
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
  } as unknown as ChatFull.channelFull;
}

function managers(overrides: Partial<GroupStickersManagers> = {}): GroupStickersManagers {
  const set = stickerSet(1);
  return {
    appChatsManager: {
      getChat: vi.fn(async() => channel(4)),
      setGroupStickerSet: vi.fn(async() => undefined),
      ...overrides.appChatsManager
    },
    appProfileManager: {
      getChatFull: vi.fn(async() => chatFull(set)),
      ...overrides.appProfileManager
    },
    appStickersManager: {
      getAllStickers: vi.fn(async() => ({_: 'messages.allStickers' as const, hash: 1, sets: [set]})),
      getEmojiStickers: vi.fn(async() => ({_: 'messages.allStickers' as const, hash: 1, sets: [stickerSet(2, true)]})),
      getStickerSet: vi.fn(async() => ({set})),
      ...overrides.appStickersManager
    },
    getAppConfig: vi.fn(async() => ({group_emoji_stickers_level_min: 5})),
    ...overrides
  };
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
    const stickerManagers = managers();
    const emojiManagers = managers({
      appStickersManager: {
        ...stickerManagers.appStickersManager,
        getEmojiStickers: vi.fn(async() => ({_: 'messages.allStickers' as const, hash: 1, sets: [emojiSet]})),
        getStickerSet: vi.fn(async() => ({set: stickerSet(3, false, 'faces')}))
      }
    });
    const controller = createGroupStickersController({
      payload: {chatId: 10 as ChatId, isEmoji: true},
      managers: emojiManagers,
      eventSource: source
    });

    await controller.load();
    expect(emojiManagers.appStickersManager.getEmojiStickers).toHaveBeenCalledOnce();
    expect(emojiManagers.appStickersManager.getAllStickers).not.toHaveBeenCalled();
    expect(controller.getSnapshot().sets).toEqual([emojiSet]);

    controller.setQuery('faces');
    await vi.advanceTimersByTimeAsync(300);
    expect(controller.getSnapshot()).toMatchObject({searchFinished: true, foundSet: undefined});
    controller.dispose();
    vi.useRealTimers();
  });

  it('tracks live manager state and gates emoji packs by the current group level', async() => {
    const source = eventSource();
    let currentChat = channel(3);
    let currentFull = chatFull(stickerSet(1, true));
    const applied = vi.fn(async() => undefined);
    const controller = createGroupStickersController({
      payload: {chatId: 10 as ChatId, isEmoji: true},
      eventSource: source,
      managers: managers({
        appChatsManager: {
          getChat: vi.fn(async() => currentChat),
          setGroupStickerSet: applied
        },
        appProfileManager: {
          getChatFull: vi.fn(async() => currentFull)
        }
      })
    });
    await controller.load();

    const nextSet = stickerSet(9, true, 'new_faces');
    expect(await controller.applySet(nextSet)).toBe('level-required');
    expect(applied).not.toHaveBeenCalled();

    currentChat = channel(6);
    currentFull = chatFull(nextSet);
    source.dispatch('chat_update', 10 as ChatId);
    source.dispatch('chat_full_update', 10 as ChatId);
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.getSnapshot().chat).toBe(currentChat);
    expect(controller.getSnapshot().currentSet).toBe(nextSet);

    expect(await controller.applySet(undefined)).toBe('applied');
    expect(applied).toHaveBeenCalledWith(10, undefined, true);
    controller.dispose();
    source.dispatch('chat_update', 10 as ChatId);
    expect(controller.getSnapshot().chat).toBe(currentChat);
  });
});
