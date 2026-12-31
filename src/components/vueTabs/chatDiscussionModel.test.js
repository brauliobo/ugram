import '@helpers/peerIdPolyfill';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {createChatDiscussionController} from '@components/vueTabs/chatDiscussionModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
import {BACKEND_EVENTS} from '@backend';

function channel(id, title, options = {}) {
  return {
    _: 'channel',
    id,
    access_hash: 1,
    title,
    username: options.username,
    pFlags: {broadcast: options.broadcast ?? false},
    admin_rights: options.canChangeInfo === false ? undefined : {
      _: 'chatAdminRights',
      pFlags: {change_info: true}
    }
  };
}

function channelFull(id, linkedChatId, hiddenPrehistory = false) {
  return {
    _: 'channelFull',
    id,
    pFlags: {hidden_prehistory: hiddenPrehistory},
    linked_chat_id: linkedChatId
  };
}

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

function setupServices(chatsList, linkedFull = channelFull(100), overrides = {}) {
  const byId = new Map(chatsList.map((chat) => [chat.id, chat]));
  const setDiscussionGroup = vi.fn(async() => undefined);
  const chats = {
    getChat: vi.fn(async(chatId) => byId.get(chatId)),
    getGroupsForDiscussion: vi.fn(async() => chatsList.filter((chat) => chat._ === 'channel' && !chat.pFlags?.broadcast)),
    isBroadcast: vi.fn(async(chatId) => chatId === 100),
    isForum: vi.fn(async() => false),
    isPublic: vi.fn(async(chatId) => chatId === 100),
    setDiscussionGroup,
    ...overrides.chats
  };
  const profile = {
    getChatFull: vi.fn(async() => linkedFull),
    getChannelFull: vi.fn(async() => linkedFull),
    ...overrides.profile
  };
  mockBackend({chats, profile});
  return {chats, profile, setDiscussionGroup, byId};
}

function payload(linkedChatId) {
  return {chatId: 100, linkedChatId};
}

describe('chatDiscussionModel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads discussion groups, rights, usernames, and linked fallback rows', async() => {
    const source = channel(100, 'News', {broadcast: true, username: 'news'});
    const linked = channel(200, 'Comments', {username: 'comments'});
    setupServices([source, linked]);
    const controller = createChatDiscussionController({payload: payload(200)});
    expect(await controller.load()).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({
      status: 'ready',
      isBroadcast: true,
      canChangeInfo: true,
      linkedChatId: 200,
      chatTitle: 'News'
    });
    expect(controller.getSnapshot().rows).toHaveLength(1);
    expect(controller.getSnapshot().rows[0]).toMatchObject({chatId: 200, username: 'comments'});
    controller.dispose();
  });

  it('confirms and links a non-forum group through the limit boundary', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(201, 'Discussion');
    const {setDiscussionGroup} = setupServices([source, group], channelFull(201, undefined, true));
    const confirmLink = vi.fn(async() => true);
    const limitHandler = vi.fn((getPromise) => getPromise());
    const controller = createChatDiscussionController({
      payload: payload(),
      confirmLink,
      handleChannelsTooMuch: limitHandler
    });
    await controller.load();
    expect(await controller.link(201)).toBe('linked');
    expect(confirmLink).toHaveBeenCalledWith({
      chatId: 100,
      groupId: 201,
      isPublicChannel: true,
      isPublicGroup: false,
      hasHiddenPrehistory: true
    });
    expect(limitHandler).toHaveBeenCalledOnce();
    expect(setDiscussionGroup).toHaveBeenCalledWith(100, 201);
    expect(controller.getSnapshot()).toMatchObject({linkedChatId: 201, busyAction: undefined, status: 'ready'});
    controller.dispose();
  });

  it('rejects forum links without changing state', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(202, 'Topics');
    const {chats, setDiscussionGroup} = setupServices([source, group]);
    const confirmLink = vi.fn(async() => true);
    const controller = createChatDiscussionController({payload: payload(), confirmLink});
    vi.mocked(chats.isForum).mockResolvedValue(true);
    await controller.load();
    expect(await controller.link(202)).toBe('forbidden');
    expect(confirmLink).not.toHaveBeenCalled();
    expect(setDiscussionGroup).not.toHaveBeenCalled();
    expect(controller.getSnapshot().busyAction).toBeUndefined();
    controller.dispose();
  });

  it('unlinks a channel and updates its model after a full-chat event', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(203, 'Discussion');
    const sourceEvents = eventSource();
    const {profile, setDiscussionGroup} = setupServices([source, group], channelFull(100, 203));
    const controller = createChatDiscussionController({
      payload: payload(203),
      eventSource: sourceEvents,
      confirmUnlink: async() => true
    });
    await controller.load();
    expect(await controller.unlink()).toBe(true);
    expect(setDiscussionGroup).toHaveBeenCalledWith(100, undefined);
    expect(controller.getSnapshot().linkedChatId).toBeUndefined();
    sourceEvents.dispatch(BACKEND_EVENTS.CHAT_FULL_UPDATE, 100);
    await vi.waitFor(() => expect(controller.getSnapshot().linkedChatId).toBe(203));
    controller.dispose();
    sourceEvents.dispatch(BACKEND_EVENTS.CHAT_FULL_UPDATE, 100);
    expect(profile.getChannelFull).toHaveBeenCalledOnce();
  });

  it('cleans loading and action errors, including legacy group close behavior', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(204, 'Discussion');
    const {chats} = setupServices([source, group]);
    const loadError = new Error('load failed');
    vi.mocked(chats.getGroupsForDiscussion).mockRejectedValueOnce(loadError);
    const onError = vi.fn();
    const controller = createChatDiscussionController({payload: payload(), onError});
    expect(await controller.load()).toBe(false);
    expect(controller.getSnapshot()).toMatchObject({status: 'error', isLoading: false, busyAction: undefined});
    expect(onError).toHaveBeenCalledWith(loadError);
    controller.dispose();

    setupServices([source, group], channelFull(100), {
      chats: {
        isBroadcast: vi.fn(async() => false),
        getGroupsForDiscussion: vi.fn(async() => []),
        setDiscussionGroup: vi.fn().mockRejectedValue(new Error('unlink failed'))
      }
    });
    const close = vi.fn();
    const groupController = createChatDiscussionController({
      payload: {chatId: 204, linkedChatId: 100},
      confirmUnlink: async() => true,
      close,
      onError
    });
    await groupController.load();
    expect(await groupController.unlink()).toBe(false);
    expect(close).toHaveBeenCalledOnce();
    expect(groupController.getSnapshot().busyAction).toBeUndefined();
    groupController.dispose();
  });

  it('creates a group through the explicit legacy boundary and links it', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(205, 'Created Discussion');
    const {setDiscussionGroup} = setupServices([source, group]);
    const removeFromHistory = vi.fn();
    let onCreated;
    const createGroup = vi.fn(async(options) => {
      onCreated = options.onCreated;
    });
    const controller = createChatDiscussionController({
      payload: payload(),
      createGroup,
      removeFromHistory
    });
    await controller.load();
    expect(await controller.createGroup()).toBe(true);
    expect(createGroup).toHaveBeenCalledWith(expect.objectContaining({title: 'News Chat'}));
    await onCreated?.(205);
    expect(removeFromHistory).toHaveBeenCalledOnce();
    expect(setDiscussionGroup).toHaveBeenCalledWith(100, 205);
    expect(controller.getSnapshot()).toMatchObject({linkedChatId: 205, busyAction: undefined, status: 'ready'});
    controller.dispose();
  });

  it('preserves ready state during background reload and reload errors', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(206, 'Discussion');
    const {chats} = setupServices([source, group]);
    const controller = createChatDiscussionController({payload: payload()});
    expect(await controller.load()).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});

    let resolveReload;
    vi.mocked(chats.getGroupsForDiscussion).mockImplementationOnce(() => new Promise((resolve) => {
      resolveReload = () => resolve([group]);
    }));
    const reloadPromise = controller.load();
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
    await Promise.resolve();
    await Promise.resolve();
    resolveReload();
    expect(await reloadPromise).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});

    vi.mocked(chats.getGroupsForDiscussion).mockRejectedValueOnce(new Error('refresh failed'));
    expect(await controller.load()).toBe(false);
    expect(controller.getSnapshot()).toMatchObject({status: 'ready', isLoading: false});
    expect(controller.getSnapshot().error).toBeInstanceOf(Error);
    controller.dispose();
  });
});
