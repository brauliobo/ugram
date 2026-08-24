import '@helpers/peerIdPolyfill';
import type AppSelectPeers from '@components/appSelectPeers';
import type {ChannelParticipant, Chat, ChatFull, User} from '@layer';
import type {AppManagers} from '@lib/managers';
import type {ChatMembersTabBridge} from '@components/vueTabs/chatMembersModel';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatMembersTab from '@components/vueTabs/ChatMembersTab.vue';
import type {
  ChatMembersContextMenuFactory,
  ChatMembersManagers,
  ChatMembersSelectorFactory
} from '@components/vueTabs/chatMembersModel';

type ChatMembersE2EState = {
  participantLoads: number,
  openedAddPeerIds: number[],
  hiddenToggles: boolean[],
  contextMenuCreated: number,
  contextMenuDestroyed: number,
  selectorDestroyed: number,
  destroy: () => void
};

type ChatMembersE2EProps = {
  tab: ChatMembersTabBridge,
  chatId: ChatId,
  managers: ChatMembersManagers,
  selectorManagers: AppManagers,
  selectorFactory: ChatMembersSelectorFactory,
  contextMenuFactory: ChatMembersContextMenuFactory,
  openAddMembers: (peerId: PeerId, slider: ChatMembersTabBridge['slider']) => void,
  handleChannelsTooMuch: (getPromise: () => Promise<unknown>) => Promise<unknown>
};

function createParticipant(userId: UserId): ChannelParticipant.channelParticipant {
  return {
    _: 'channelParticipant',
    user_id: userId,
    date: 1700000000,
    flags: 0
  };
}

function createSelectorFactory(state: ChatMembersE2EState): ChatMembersSelectorFactory {
  return (options) => {
    const scrollableContainer = document.createElement('div');
    scrollableContainer.className = 'selector-scrollable';
    const list = document.createElement('div');
    list.className = 'chatlist';
    scrollableContainer.append(list);
    options.appendTo.append(scrollableContainer);

    const participants = new Map<PeerId, ChannelParticipant>();
    const selector = {
      scrollable: {
        container: scrollableContainer,
        append(...elements: (string | Node)[]) {
          const lastElement = scrollableContainer.lastElementChild;
          scrollableContainer.append(...elements);
          if(elements[1] === lastElement) {
            scrollableContainer.append(lastElement);
          }
        }
      },
      participants,
      destroy() {
        state.selectorDestroyed++;
      }
    } as unknown as AppSelectPeers;

    const loadPromise = Promise.resolve().then(async() => {
      const result = await (options.managers as AppManagers).appProfileManager.getParticipants({
        id: options.peerId.toChatId(),
        limit: 50,
        offset: 0,
        filter: {_: 'channelParticipantsSearch', q: ''}
      });
      state.participantLoads++;

      result.participants.forEach((participant) => {
        const peerId = (participant as ChannelParticipant.channelParticipant).user_id.toPeerId(false);
        participants.set(peerId, participant as ChannelParticipant);
        const row = document.createElement('div');
        row.className = 'chatlist-chat row';
        row.dataset.peerId = String(peerId);
        row.textContent = `Participant ${String(peerId.toUserId())}`;
        list.append(row);
      });
    });

    return {selector, loadPromise};
  };
}

function createContextMenuFactory(state: ChatMembersE2EState): ChatMembersContextMenuFactory {
  return () => {
    state.contextMenuCreated++;
    return {
      element: undefined,
      open: () => false,
      destroy: () => {
        state.contextMenuDestroyed++;
      }
    };
  };
}

export function mountChatMembersE2E() {
  const host = document.createElement('div');
  host.className = 'chat-members-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  host.append(target, content, title);

  const middleware = getMiddleware();
  let mount: VueMountHandle | undefined;
  const state: ChatMembersE2EState = {
    participantLoads: 0,
    openedAddPeerIds: [],
    hiddenToggles: [],
    contextMenuCreated: 0,
    contextMenuDestroyed: 0,
    selectorDestroyed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__chatMembersVueE2E;
    }
  };

  const chat = {
    _: 'chat',
    id: 42,
    title: 'Members',
    participants_count: 250,
    pFlags: {creator: true}
  } as Chat.chat;
  const managers: ChatMembersManagers = {
    appChatsManager: {
      getChat: async() => chat,
      isBroadcast: async() => false,
      toggleParticipantsHidden: async(_chatId, enabled) => {
        state.hiddenToggles.push(enabled);
      }
    },
    appProfileManager: {
      getChannelFull: async() => ({
        _: 'channelFull',
        pFlags: {participants_hidden: false}
      } as unknown as ChatFull.channelFull)
    },
    getAppConfig: async() => ({hidden_members_group_size_min: 200})
  };
  const selectorManagers = {
    appProfileManager: {
      getParticipants: async() => ({
        _: 'channels.channelParticipants',
        count: 1,
        participants: [createParticipant(7 as UserId)],
        users: [] as User[]
      })
    }
  } as unknown as AppManagers;
  const tab: ChatMembersTabBridge = {
    header: document.createElement('div'),
    close: () => true,
    setConfirmationGuard: () => {},
    container: host,
    content,
    title,
    slider: {} as ChatMembersTabBridge['slider'],
    middleware: middleware.get()
  };

  mount = mountVue<ChatMembersE2EProps>({
    component: ChatMembersTab,
    target,
    props: {
      tab,
      chatId: 42 as ChatId,
      managers,
      selectorManagers,
      selectorFactory: createSelectorFactory(state),
      contextMenuFactory: createContextMenuFactory(state),
      openAddMembers: (peerId: PeerId) => {
        state.openedAddPeerIds.push(Number(peerId.toChatId()));
      },
      handleChannelsTooMuch: (getPromise: () => Promise<unknown>) => getPromise()
    }
  });

  (window as any).__chatMembersVueE2E = state;
  return state;
}
