import '@helpers/peerIdPolyfill';
import type {ChatInviteImporter, User} from '@layer';
import {getMiddleware} from '@helpers/middleware';
import EventListenerBase from '@helpers/eventListenerBase';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatRequestsTab from '@components/vueTabs/ChatRequestsTab.vue';
import type {ChatRequestsManager, ChatRequestsTabBridge} from '@components/vueTabs/chatRequestsModel';

type ChatRequestsE2EState = {
  loadQueries: string[],
  approved: number[],
  dismissed: number[],
  openedPeerIds: number[],
  finishChanges: number[],
  dispatchClose: () => void,
  destroy: () => void
};

type ChatRequestsE2EProps = {
  tab: ChatRequestsTabBridge,
  chatId: ChatId,
  managers: ChatRequestsManager,
  navigation: {openPeer: (peerId: PeerId) => void}
};

function requestedUser(id: number, firstName: string, username: string): User {
  return {
    _: 'user',
    id,
    access_hash: 1,
    first_name: firstName,
    username,
    pFlags: {}
  } as User;
}

function requestedImporter(userId: number): ChatInviteImporter {
  return {
    _: 'chatInviteImporter',
    user_id: userId,
    date: 1700000000 + userId,
    pFlags: {requested: true}
  };
}

export function mountChatRequestsE2E() {
  const host = document.createElement('div');
  host.className = 'chat-requests-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  host.append(target);

  const middleware = getMiddleware();
  const eventListener = new EventListenerBase<{close: () => void, finish: (changedLength: number) => void}>();
  let mount: VueMountHandle | undefined;
  const state: ChatRequestsE2EState = {
    loadQueries: [],
    approved: [],
    dismissed: [],
    openedPeerIds: [],
    finishChanges: [],
    dispatchClose: () => eventListener.dispatchEvent('close'),
    destroy() {
      mount?.unmount();
      mount = undefined;
      middleware.destroy();
      host.remove();
      delete (window as any).__chatRequestsVueE2E;
    }
  };

  const managers: ChatRequestsManager = {
    appChatInvitesManager: {
      getChatInviteImporters: async({q}) => {
        state.loadQueries.push(q || '');
        if(q) {
          return {
            _: 'messages.chatInviteImporters',
            count: 1,
            importers: [requestedImporter(102)],
            users: [requestedUser(102, 'Grace Hopper', 'grace')]
          };
        }

        return {
          _: 'messages.chatInviteImporters',
          count: 2,
          importers: [requestedImporter(101), requestedImporter(102)],
          users: [
            requestedUser(101, 'Ada Lovelace', 'ada'),
            requestedUser(102, 'Grace Hopper', 'grace')
          ]
        };
      }
    },
    appChatsManager: {
      isBroadcast: async() => false,
      hideChatJoinRequest: async(_chatId, userId, approved) => {
        (approved ? state.approved : state.dismissed).push(Number(userId));
      }
    }
  };

  const tab: ChatRequestsTabBridge = {
    header: document.createElement('div'),
    close: () => true,
    setConfirmationGuard: () => {},
    container: host,
    title: document.createElement('div'),
    middleware: middleware.get(),
    eventListener
  };

  eventListener.addEventListener('finish', (changedLength) => {
    state.finishChanges.push(changedLength);
  });

  mount = mountVue<ChatRequestsE2EProps>({
    component: ChatRequestsTab,
    target,
    props: {
      tab,
      chatId: 77 as ChatId,
      managers,
      navigation: {
        openPeer: (peerId: PeerId) => {
          state.openedPeerIds.push(Number(peerId));
        }
      }
    }
  });

  (window as any).__chatRequestsVueE2E = state;
  return state;
}
