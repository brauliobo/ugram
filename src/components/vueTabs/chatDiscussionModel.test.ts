import '@helpers/peerIdPolyfill';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {Chat, ChatFull} from '@layer';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';
import {
  createChatDiscussionController,
  type ChatDiscussionManagers,
  type ChatDiscussionPayload
} from '@components/vueTabs/chatDiscussionModel';

function channel(id: number, title: string, options: {broadcast?: boolean, username?: string, canChangeInfo?: boolean} = {}) {
  return {
    _: 'channel',
    id: id as ChatId,
    access_hash: 1,
    title,
    username: options.username,
    pFlags: {broadcast: options.broadcast ?? false},
    admin_rights: options.canChangeInfo === false ? undefined : {
      _: 'chatAdminRights',
      pFlags: {change_info: true}
    }
  } as Chat.channel;
}

function channelFull(id: number, linkedChatId?: number, hiddenPrehistory = false) {
  return {
    _: 'channelFull',
    id: id as ChatId,
    pFlags: {hidden_prehistory: hiddenPrehistory},
    linked_chat_id: linkedChatId as ChatId | undefined
  } as ChatFull.channelFull;
}

function eventSource() {
  const listeners = new Map<string, (value: any) => void>();
  return {
    addEventListener(name: string, listener: (value: any) => void) {
      listeners.set(name, listener);
    },
    removeEventListener(name: string, listener: (value: any) => void) {
      if(listeners.get(name) === listener) listeners.delete(name);
    },
    dispatch(name: string, value: any) {
      listeners.get(name)?.(value);
    }
  } as RootScopeEventSource & {dispatch: (name: string, value: any) => void};
}

function createManagers(chats: Chat[], linkedFull = channelFull(100)) {
  const byId = new Map(chats.map((chat) => [chat.id, chat]));
  const setDiscussionGroup = vi.fn(async() => undefined);
  const managers = {
    appChatsManager: {
      getChat: vi.fn(async(chatId: ChatId) => byId.get(chatId) as Chat),
      getGroupsForDiscussion: vi.fn(async() => chats.filter((chat): chat is Chat.channel =>
        chat._ === 'channel' && !chat.pFlags?.broadcast
      )),
      isBroadcast: vi.fn(async(chatId: ChatId) => chatId === 100),
      isForum: vi.fn(async() => false),
      isPublic: vi.fn(async(chatId: ChatId) => chatId === 100),
      setDiscussionGroup
    },
    appProfileManager: {
      getChatFull: vi.fn(async() => linkedFull),
      getChannelFull: vi.fn(async() => linkedFull)
    }
  } as unknown as ChatDiscussionManagers;

  return {managers, setDiscussionGroup, byId};
}

function payload(linkedChatId?: ChatId): ChatDiscussionPayload {
  return {chatId: 100 as ChatId, linkedChatId};
}

describe('chatDiscussionModel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('loads discussion groups, rights, usernames, and linked fallback rows', async() => {
    const source = channel(100, 'News', {broadcast: true, username: 'news'});
    const linked = channel(200, 'Comments', {username: 'comments'});
    const {managers} = createManagers([source, linked]);
    const controller = createChatDiscussionController({
      payload: payload(200 as ChatId),
      managers
    });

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

  it('confirms and manager-links a non-forum group through the limit boundary', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(201, 'Discussion');
    const {managers, setDiscussionGroup} = createManagers([source, group], channelFull(201, undefined, true));
    const confirmLink = vi.fn(async() => true);
    const limitHandler = vi.fn((getPromise: () => Promise<unknown>) => getPromise());
    const controller = createChatDiscussionController({
      payload: payload(),
      managers,
      confirmLink,
      handleChannelsTooMuch: limitHandler
    });

    await controller.load();
    expect(await controller.link(201 as ChatId)).toBe('linked');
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

  it('rejects forum links without changing the manager state', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(202, 'Topics');
    const {managers, setDiscussionGroup} = createManagers([source, group]);
    const confirmLink = vi.fn(async() => true);
    const controller = createChatDiscussionController({payload: payload(), managers, confirmLink});
    const chatsManager = managers.appChatsManager as ChatDiscussionManagers['appChatsManager'];
    vi.mocked(chatsManager.isForum).mockResolvedValue(true);

    await controller.load();
    expect(await controller.link(202 as ChatId)).toBe('forbidden');
    expect(confirmLink).not.toHaveBeenCalled();
    expect(setDiscussionGroup).not.toHaveBeenCalled();
    expect(controller.getSnapshot().busyAction).toBeUndefined();
    controller.dispose();
  });

  it('unlinks a channel and updates its model after a full-chat event', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(203, 'Discussion');
    const sourceEvents = eventSource();
    const {managers, setDiscussionGroup} = createManagers([source, group], channelFull(100, 203));
    const controller = createChatDiscussionController({
      payload: payload(203 as ChatId),
      managers,
      eventSource: sourceEvents,
      confirmUnlink: async() => true
    });

    await controller.load();
    expect(await controller.unlink()).toBe(true);
    expect(setDiscussionGroup).toHaveBeenCalledWith(100, undefined);
    expect(controller.getSnapshot().linkedChatId).toBeUndefined();

    sourceEvents.dispatch('chat_full_update', 100 as ChatId);
    await vi.waitFor(() => expect(controller.getSnapshot().linkedChatId).toBe(203));
    controller.dispose();
    sourceEvents.dispatch('chat_full_update', 100 as ChatId);
    expect(managers.appProfileManager.getChannelFull).toHaveBeenCalledOnce();
  });

  it('cleans loading and action errors, including legacy group close behavior', async() => {
    const source = channel(100, 'News', {broadcast: true});
    const group = channel(204, 'Discussion');
    const {managers} = createManagers([source, group]);
    const loadError = new Error('load failed');
    vi.mocked(managers.appChatsManager.getGroupsForDiscussion).mockRejectedValueOnce(loadError);
    const onError = vi.fn();
    const controller = createChatDiscussionController({payload: payload(), managers, onError});

    expect(await controller.load()).toBe(false);
    expect(controller.getSnapshot()).toMatchObject({status: 'error', isLoading: false, busyAction: undefined});
    expect(onError).toHaveBeenCalledWith(loadError);
    controller.dispose();

    const failingManagers = createManagers([source, group]).managers;
    vi.mocked(failingManagers.appChatsManager.setDiscussionGroup).mockRejectedValue(new Error('unlink failed'));
    const close = vi.fn();
    const groupController = createChatDiscussionController({
      payload: {chatId: 204 as ChatId, linkedChatId: 100 as ChatId},
      managers: {
        ...failingManagers,
        appChatsManager: {
          ...failingManagers.appChatsManager,
          isBroadcast: vi.fn(async() => false),
          getGroupsForDiscussion: vi.fn(async() => [])
        }
      },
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
    const {managers, setDiscussionGroup} = createManagers([source, group]);
    const removeFromHistory = vi.fn();
    let onCreated: ((chatId: ChatId) => MaybePromise<void>) | undefined;
    const createGroup = vi.fn(async(options: {title: string, onCreated: (chatId: ChatId) => MaybePromise<void>}) => {
      onCreated = options.onCreated;
    });
    const controller = createChatDiscussionController({
      payload: payload(),
      managers,
      createGroup,
      removeFromHistory
    });

    await controller.load();
    expect(await controller.createGroup()).toBe(true);
    expect(createGroup).toHaveBeenCalledWith(expect.objectContaining({title: 'News Chat'}));
    await onCreated?.(205 as ChatId);
    expect(removeFromHistory).toHaveBeenCalledOnce();
    expect(setDiscussionGroup).toHaveBeenCalledWith(100, 205);
    expect(controller.getSnapshot()).toMatchObject({linkedChatId: 205, busyAction: undefined, status: 'ready'});
    controller.dispose();
  });
});
