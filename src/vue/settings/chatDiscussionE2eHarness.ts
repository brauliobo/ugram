import '@helpers/peerIdPolyfill';
import type {Chat, ChatFull} from '@layer';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatDiscussionTab from '@components/vueTabs/ChatDiscussionTab.vue';
import type {
  ChatDiscussionCreateGroup,
  ChatDiscussionManagers,
  ChatDiscussionPayload,
  ChatDiscussionTabBridge
} from '@components/vueTabs/chatDiscussionModel';
import type {RootScopeEventSource} from '@/vue/adapters/rootScope';

type ChatDiscussionE2EState = {
  linkCalls: number[],
  unlinkCalls: number[],
  openedPeerIds: number[],
  linkConfirmations: number,
  unlinkConfirmations: number,
  forbiddenAttempts: number,
  createdTitle?: string,
  createdGroupId?: number,
  removedFromHistory: number,
  closed: number,
  destroy: () => void,
  setLinkFailure: (value: boolean) => void
};

type ChatDiscussionE2EProps = {
  tab: ChatDiscussionTabBridge,
  payload: ChatDiscussionPayload,
  managers: ChatDiscussionManagers,
  eventSource: RootScopeEventSource,
  showAvatars: boolean,
  animationLoader: () => MaybePromise<(() => void) | void>,
  navigation: {openPeer: (peerId: PeerId) => MaybePromise<void>},
  handleChannelsTooMuch: (getPromise: () => Promise<unknown>) => Promise<unknown>,
  confirmLink: () => MaybePromise<boolean>,
  confirmUnlink: () => MaybePromise<boolean>,
  createGroup: ChatDiscussionCreateGroup,
  removeFromHistory: () => unknown,
  onError: (error: unknown) => void
};

function discussionChannel(id: number, title: string, broadcast = false, username?: string) {
  return {
    _: 'channel',
    id: id as ChatId,
    access_hash: 1,
    title,
    username,
    pFlags: {broadcast},
    admin_rights: {
      _: 'chatAdminRights',
      pFlags: {change_info: true}
    }
  } as Chat.channel;
}

function fullChat(id: number, linkedChatId?: number) {
  return {
    _: 'channelFull',
    id: id as ChatId,
    pFlags: {hidden_prehistory: false},
    linked_chat_id: linkedChatId as ChatId | undefined
  } as unknown as ChatFull.channelFull;
}

function createEventSource() {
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
  } as RootScopeEventSource;
}

export function mountChatDiscussionE2E() {
  const middleware = getMiddleware();
  const eventSource = createEventSource();
  const host = document.createElement('div');
  host.className = 'chat-discussion-e2e-host';
  const target = document.createElement('div');
  host.append(target);
  document.body.append(host);

  const chats = new Map<ChatId, Chat>([
    [100 as ChatId, discussionChannel(100, 'News', true, 'news')],
    [201 as ChatId, discussionChannel(201, 'Discussion')],
    [202 as ChatId, discussionChannel(202, 'Topics')],
    [203 as ChatId, discussionChannel(203, 'Created Discussion')]
  ]);
  let linkedChatId: ChatId | undefined;
  let failLink = false;
  let mount: VueMountHandle | undefined;
  const state: ChatDiscussionE2EState = {
    linkCalls: [],
    unlinkCalls: [],
    openedPeerIds: [],
    linkConfirmations: 0,
    unlinkConfirmations: 0,
    forbiddenAttempts: 0,
    removedFromHistory: 0,
    closed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__chatDiscussionVueE2E;
    },
    setLinkFailure(value) {
      failLink = value;
    }
  };

  const managers: ChatDiscussionManagers = {
    appChatsManager: {
      getChat: async(chatId) => chats.get(chatId) as Chat,
      getGroupsForDiscussion: async() => [chats.get(201 as ChatId)!, chats.get(202 as ChatId)!],
      isBroadcast: async(chatId) => chatId === 100,
      isForum: async(chatId) => chatId === 202,
      isPublic: async(chatId) => chatId === 100,
      setDiscussionGroup: async(chatId, groupId) => {
        if(groupId) {
          state.linkCalls.push(Number(groupId));
          if(failLink) throw new Error('preview link failed');

          linkedChatId = groupId;
        } else {
          state.unlinkCalls.push(Number(chatId));
          linkedChatId = undefined;
        }
      }
    },
    appProfileManager: {
      getChatFull: async(chatId) => fullChat(Number(chatId), linkedChatId ? Number(linkedChatId) : undefined),
      getChannelFull: async(chatId) => fullChat(Number(chatId), linkedChatId ? Number(linkedChatId) : undefined)
    }
  };

  const tab: ChatDiscussionTabBridge = {
    header: document.createElement('div'),
    title: document.createElement('div'),
    container: host,
    content: target,
    middleware: middleware.get(),
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {}
  };

  mount = mountVue<ChatDiscussionE2EProps>({
    component: ChatDiscussionTab,
    target,
    props: {
      tab,
      payload: {chatId: 100 as ChatId},
      managers,
      eventSource,
      showAvatars: false,
      animationLoader: async() => undefined,
      navigation: {
        openPeer: async(peerId) => {
          state.openedPeerIds.push(Number(peerId.toChatId()));
        }
      },
      handleChannelsTooMuch: async(getPromise) => getPromise(),
      confirmLink: async() => {
        state.linkConfirmations++;
        return true;
      },
      confirmUnlink: async() => {
        state.unlinkConfirmations++;
        return true;
      },
      createGroup: async({title, onCreated}) => {
        state.createdTitle = title;
        state.createdGroupId = 203;
        await onCreated(203 as ChatId);
      },
      removeFromHistory: () => {
        state.removedFromHistory++;
      },
      onError: () => {}
    }
  });

  (window as any).__chatDiscussionVueE2E = state;
  return state;
}
