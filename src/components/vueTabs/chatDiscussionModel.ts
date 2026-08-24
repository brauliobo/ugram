import type {Chat, ChatFull} from '@layer';
import hasRights from '@appManagers/utils/chats/hasRights';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import type {Middleware} from '@helpers/middleware';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {subscribeToRootScopeEvent, type RootScopeEventSource} from '@/vue/adapters/rootScope';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';

export type ChatDiscussionPayload = {
  chatId: ChatId,
  linkedChatId?: ChatId
};

export type ChatDiscussionTabBridge = VueTabBridge & {
  title: HTMLElement,
  container: HTMLElement,
  content: HTMLElement,
  middleware: Middleware
};

export type ChatDiscussionManagers = {
  appChatsManager: {
    getChat: (chatId: ChatId) => MaybePromise<Chat>,
    getGroupsForDiscussion: () => MaybePromise<Chat[]>,
    isBroadcast: (chatId: ChatId) => MaybePromise<boolean>,
    isForum: (chatId: ChatId) => MaybePromise<boolean>,
    isPublic: (chatId: ChatId) => MaybePromise<boolean>,
    setDiscussionGroup: (chatId: ChatId, groupId?: ChatId) => MaybePromise<unknown>
  },
  appProfileManager: {
    getChatFull: (chatId: ChatId) => MaybePromise<ChatFull>,
    getChannelFull: (chatId: ChatId) => MaybePromise<ChatFull.channelFull>
  }
};

export type ChatDiscussionRow = {
  chat: Chat,
  chatId: ChatId,
  peerId: PeerId,
  username?: string
};

export type ChatDiscussionSnapshot = {
  status: 'loading' | 'ready' | 'error',
  isLoading: boolean,
  isBroadcast: boolean,
  canChangeInfo: boolean,
  chatTitle?: string,
  linkedChatId?: ChatId,
  rows: ChatDiscussionRow[],
  busyAction?: 'link' | 'unlink' | 'create',
  error?: unknown
};

export type ChatDiscussionLinkConfirmation = {
  chatId: ChatId,
  groupId: ChatId,
  isPublicChannel: boolean,
  isPublicGroup: boolean,
  hasHiddenPrehistory: boolean
};

export type ChatDiscussionUnlinkConfirmation = {
  chatId: ChatId,
  linkedChatId: ChatId,
  isBroadcast: boolean
};

export type ChatDiscussionCreateGroup = (options: {
  title: string,
  onCreated: (chatId: ChatId) => MaybePromise<void>
}) => MaybePromise<void>;

export type ChatDiscussionController = {
  getSnapshot: () => ChatDiscussionSnapshot,
  subscribe: (listener: (snapshot: ChatDiscussionSnapshot) => void) => () => void,
  load: () => Promise<boolean>,
  link: (groupId: ChatId) => Promise<'linked' | 'cancelled' | 'forbidden' | 'failed'>,
  unlink: () => Promise<boolean>,
  createGroup: () => Promise<boolean>,
  dispose: () => void
};

export type ChatDiscussionControllerOptions = {
  payload: ChatDiscussionPayload,
  managers: ChatDiscussionManagers,
  eventSource?: RootScopeEventSource,
  handleChannelsTooMuch?: (getPromise: () => Promise<unknown>) => Promise<unknown>,
  confirmLink?: (details: ChatDiscussionLinkConfirmation) => MaybePromise<boolean>,
  confirmUnlink?: (details: ChatDiscussionUnlinkConfirmation) => MaybePromise<boolean>,
  createGroup?: ChatDiscussionCreateGroup,
  removeFromHistory?: () => unknown,
  getChatTitle?: (chatId: ChatId) => MaybePromise<string>,
  close?: () => unknown,
  onError?: (error: unknown) => void
};

function peerKey(peerId: PeerId) {
  return String(peerId);
}

function isChangeInfoAllowed(chat: Chat) {
  return chat._ !== 'chatEmpty' && hasRights(chat, 'change_info');
}

function getChatTitle(chat: Chat) {
  return 'title' in chat ? chat.title : undefined;
}

function createRow(chat: Chat): ChatDiscussionRow {
  return {
    chat,
    chatId: chat.id,
    peerId: chat.id.toPeerId(true),
    username: getPeerActiveUsernames(chat)[0]
  };
}

function hasRow(rows: ChatDiscussionRow[], chatId: ChatId) {
  return rows.some((row) => row.chatId === chatId);
}

function hasHiddenPrehistory(chatFull: ChatFull) {
  return chatFull._ === 'chatFull' || (
    chatFull._ === 'channelFull' && !!chatFull.pFlags?.hidden_prehistory
  );
}

export function createChatDiscussionController(
  options: ChatDiscussionControllerOptions
): ChatDiscussionController {
  const lifecycle = createAdapterLifecycle();
  const listeners = new Set<(snapshot: ChatDiscussionSnapshot) => void>();
  let disposed = false;
  let loaded = false;
  let sourceChat: Chat | undefined;
  let rows: ChatDiscussionRow[] = [];
  let linkedChatId = options.payload.linkedChatId;
  let busyAction: ChatDiscussionSnapshot['busyAction'];
  let snapshot: ChatDiscussionSnapshot = {
    status: 'loading',
    isLoading: true,
    isBroadcast: false,
    canChangeInfo: false,
    chatTitle: undefined,
    linkedChatId,
    rows: []
  };

  const emit = () => {
    if(disposed) return;

    snapshot = {
      ...snapshot,
      linkedChatId,
      rows: [...rows],
      busyAction
    };
    listeners.forEach((listener) => listener(snapshot));
  };

  const reportError = (error: unknown) => {
    if(disposed) return;

    snapshot = {
      ...snapshot,
      status: 'error',
      isLoading: false,
      error
    };
    options.onError?.(error);
    emit();
  };

  const syncReady = () => {
    snapshot = {
      ...snapshot,
      status: 'ready',
      isLoading: false,
      error: undefined
    };
    emit();
  };

  const setDiscussionGroup = (chatId: ChatId, groupId?: ChatId) => {
    const promise = () => Promise.resolve(
      options.managers.appChatsManager.setDiscussionGroup(chatId, groupId)
    );
    return options.handleChannelsTooMuch ? options.handleChannelsTooMuch(promise) : promise();
  };

  const updateLinkedRow = async(chatId: ChatId) => {
    if(hasRow(rows, chatId)) return;

    const chat = await options.managers.appChatsManager.getChat(chatId);
    if(disposed) return;

    rows = [...rows, createRow(chat)];
  };

  const onDialogMigrate = ({migrateFrom, migrateTo}: {migrateFrom: PeerId, migrateTo: PeerId}) => {
    if(disposed) return;

    const index = rows.findIndex((row) => peerKey(row.peerId) === peerKey(migrateFrom));
    if(index === -1) return;

    const previousChatId = rows[index].chatId;
    const migratedChatId = migrateTo.toChatId();
    rows = [...rows.slice(0, index), {
      ...rows[index],
      chatId: migratedChatId,
      peerId: migrateTo
    }, ...rows.slice(index + 1)];
    if(linkedChatId === previousChatId) {
      linkedChatId = migratedChatId;
    }
    emit();
  };

  const onChatFullUpdate = async(updatedChatId: ChatId) => {
    if(disposed || !loaded || !snapshot.isBroadcast || updatedChatId !== options.payload.chatId) return;

    try {
      const channelFull = await options.managers.appProfileManager.getChannelFull(updatedChatId);
      if(disposed) return;

      linkedChatId = channelFull.linked_chat_id;
      if(linkedChatId) await updateLinkedRow(linkedChatId);
      syncReady();
    } catch(error) {
      reportError(error);
    }
  };

  subscribeToRootScopeEvent('dialog_migrate', onDialogMigrate, lifecycle, options.eventSource);
  subscribeToRootScopeEvent('chat_full_update', onChatFullUpdate, lifecycle, options.eventSource);

  const load = async() => {
    if(disposed) return false;

    snapshot = {
      ...snapshot,
      status: 'loading',
      isLoading: true,
      error: undefined
    };
    emit();

    try {
      const [isBroadcast, chat, linkedChat] = await Promise.all([
        options.managers.appChatsManager.isBroadcast(options.payload.chatId),
        options.managers.appChatsManager.getChat(options.payload.chatId),
        linkedChatId ? options.managers.appChatsManager.getChat(linkedChatId) : Promise.resolve(undefined)
      ]);
      if(disposed) return false;

      const groups = isBroadcast ? await options.managers.appChatsManager.getGroupsForDiscussion() : [];
      if(disposed) return false;

      sourceChat = chat;
      rows = groups.map(createRow);
      if(linkedChat && !hasRow(rows, linkedChat.id)) rows = [...rows, createRow(linkedChat)];
      loaded = true;
      snapshot = {
        ...snapshot,
        status: 'ready',
        isLoading: false,
        isBroadcast,
        canChangeInfo: isChangeInfoAllowed(chat),
        chatTitle: getChatTitle(chat),
        error: undefined
      };
      emit();
      return true;
    } catch(error) {
      reportError(error);
      return false;
    }
  };

  const link = async(groupId: ChatId): Promise<'linked' | 'cancelled' | 'forbidden' | 'failed'> => {
    if(disposed || !loaded || !snapshot.isBroadcast || linkedChatId || busyAction) return 'cancelled';

    busyAction = 'link';
    emit();
    try {
      if(await options.managers.appChatsManager.isForum(groupId)) return 'forbidden';

      const [isPublicGroup, isPublicChannel, groupChatFull] = await Promise.all([
        options.managers.appChatsManager.isPublic(groupId),
        options.managers.appChatsManager.isPublic(options.payload.chatId),
        options.managers.appProfileManager.getChatFull(groupId)
      ]);
      if(disposed) return 'cancelled';

      const confirmed = await options.confirmLink?.({
        chatId: options.payload.chatId,
        groupId,
        isPublicChannel,
        isPublicGroup,
        hasHiddenPrehistory: hasHiddenPrehistory(groupChatFull)
      }) ?? true;
      if(!confirmed || disposed) return 'cancelled';

      await setDiscussionGroup(options.payload.chatId, groupId);
      if(disposed) return 'cancelled';

      linkedChatId = groupId;
      snapshot = {...snapshot, error: undefined, status: 'ready'};
      return 'linked';
    } catch(error) {
      reportError(error);
      return 'failed';
    } finally {
      busyAction = undefined;
      emit();
    }
  };

  const unlink = async() => {
    if(disposed || !loaded || !linkedChatId || busyAction) return false;

    const previousLinkedChatId = linkedChatId;
    busyAction = 'unlink';
    emit();
    try {
      const confirmed = await options.confirmUnlink?.({
        chatId: options.payload.chatId,
        linkedChatId: previousLinkedChatId,
        isBroadcast: snapshot.isBroadcast
      }) ?? true;
      if(!confirmed || disposed) return false;

      await setDiscussionGroup(
        snapshot.isBroadcast ? options.payload.chatId : previousLinkedChatId,
        undefined
      );
      if(disposed) return false;

      if(!snapshot.isBroadcast) {
        options.close?.();
        return true;
      }

      linkedChatId = undefined;
      snapshot = {...snapshot, error: undefined, status: 'ready'};
      return true;
    } catch(error) {
      reportError(error);
      if(!snapshot.isBroadcast) options.close?.();
      return false;
    } finally {
      busyAction = undefined;
      emit();
    }
  };

  const createGroup = async() => {
    if(disposed || !loaded || !snapshot.isBroadcast || linkedChatId || !snapshot.canChangeInfo || busyAction || !options.createGroup) {
      return false;
    }

    busyAction = 'create';
    emit();
    try {
      const title = options.getChatTitle ?
        await options.getChatTitle(options.payload.chatId) :
        `${sourceChat ? getChatTitle(sourceChat) || '' : ''} Chat`;
      if(disposed) return false;

      await options.createGroup({
        title,
        onCreated: async(newChatId) => {
          if(disposed) return;

          options.removeFromHistory?.();
          busyAction = 'link';
          emit();
          try {
            await setDiscussionGroup(options.payload.chatId, newChatId);
            if(disposed) return;

            linkedChatId = newChatId;
            await updateLinkedRow(newChatId);
            snapshot = {...snapshot, error: undefined, status: 'ready'};
          } catch(error) {
            reportError(error);
            throw error;
          } finally {
            busyAction = undefined;
            emit();
          }
        }
      });
      return true;
    } catch(error) {
      if(!snapshot.error) reportError(error);
      return false;
    } finally {
      busyAction = undefined;
      emit();
    }
  };

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },
    load,
    link,
    unlink,
    createGroup,
    dispose() {
      if(disposed) return;

      disposed = true;
      lifecycle.dispose();
      listeners.clear();
    }
  };
}
