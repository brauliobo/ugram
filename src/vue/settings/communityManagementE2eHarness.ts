import '@helpers/peerIdPolyfill';
import type {Chat, ChatFull, CommunityPeer, CommunityPeerRequest, User} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import {getMiddleware} from '@helpers/middleware';
import type {Component} from 'vue';
import type {AppManagers} from '@lib/managers';
import AddChatToCommunityTab from '@components/vueTabs/AddChatToCommunityTab.vue';
import AddGroupToCommunityTab from '@components/vueTabs/AddGroupToCommunityTab.vue';
import CommunityChatSettingsTab from '@components/vueTabs/CommunityChatSettingsTab.vue';
import CreateCommunityTab from '@components/vueTabs/CreateCommunityTab.vue';
import EditCommunityTab from '@components/vueTabs/EditCommunityTab.vue';
import CommunityPendingRequestsTab from '@components/vueTabs/CommunityPendingRequestsTab.vue';
import type {
  CommunityEditSnapshot,
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation,
  CommunityPendingRequestsState
} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';

export type CommunityManagementE2EKind =
  | 'add-group'
  | 'create'
  | 'settings'
  | 'edit'
  | 'add-chat'
  | 'pending';

type CommunityManagementE2EState = {
  kind: CommunityManagementE2EKind,
  createCalls: number,
  editTitleCalls: Array<{chatId: ChatId, title: string}>,
  modeCalls: Array<{chatId: ChatId, mode: string}>,
  visibilityCalls: Array<{communityId: ChatId, peerId: PeerId, action: string}>,
  singleRequestCalls: Array<{peerId: PeerId, reject: boolean}>,
  bulkRequestCalls: Array<{reject: boolean}>,
  opened: string[],
  closed: number,
  destroy: () => void
};

const peerId = (id: number) => (id as ChatId).toPeerId(true);
const communityId = 100 as ChatId;
const sourcePeerId = peerId(200);
const linkedPeerId = peerId(201);

function community(): Chat.community {
  return {
    _: 'community',
    id: communityId,
    title: 'E2E Community',
    pFlags: {creator: true},
    default_banned_rights: {_: 'chatBannedRights', pFlags: {}}
  } as unknown as Chat.community;
}

function full(): ChatFull.communityFull {
  return {
    _: 'communityFull',
    id: communityId,
    linked_peers: [{
      _: 'communityPeer',
      pFlags: {},
      visible: true,
      peer: {_: 'peerChannel', channel_id: 201}
    }],
    admins_count: 2,
    kicked_count: 1,
    peer_link_requests_pending: 1
  } as unknown as ChatFull.communityFull;
}

function linkedPeer(): CommunityPeer {
  return {
    _: 'communityPeer',
    pFlags: {},
    visible: true,
    peer: {_: 'peerChannel', channel_id: 201}
  };
}

function request(): CommunityPeerRequest {
  return {
    _: 'communityPeerRequest',
    pFlags: {visible: true},
    peer: {_: 'peerChannel', channel_id: 202},
    requested_by: 9,
    date: 1
  };
}

function candidateChannel(): Chat.channel {
  return {
    _: 'channel',
    id: 203 as ChatId,
    access_hash: 203,
    title: 'E2E Candidate Group',
    photo: {_:'chatPhotoEmpty'},
    date: 1,
    pFlags: {creator: true, megagroup: true}
  } as unknown as Chat.channel;
}

function candidateBot(): User.user {
  return {
    _: 'user',
    id: 204 as UserId,
    first_name: 'E2E',
    last_name: 'Bot',
    username: 'e2e_bot',
    pFlags: {bot: true}
  } as unknown as User.user;
}

function createManagers(state: CommunityManagementE2EState): CommunityManagementManagers {
  const managers = {
    appCommunitiesManager: {
      getJoinedCommunities: async() => [community()],
      createCommunity: async() => {
        state.createCalls++;
        return 300 as ChatId;
      },
      getChatsToAdd: async() => [candidateChannel()],
      getBotsToAdd: async() => [candidateBot()],
      canManageLinkedPeers: async() => true,
      getPeersLimit: async() => 100,
      togglePeerLink: async(options: {communityId: ChatId, peerId: PeerId, action: string}) => {
        state.visibilityCalls.push(options);
        return {status: 'linked' as const};
      },
      editDefaultBannedRightsMode: async(chatId: ChatId, mode: string) => {
        state.modeCalls.push({chatId, mode});
      },
      reloadCommunity: async() => {},
      getPeerLinkRequests: async() => ({
        requests: [request()],
        total_count: 1,
        next_offset: ''
      }),
      togglePeerLinkRequestApproval: async(options: {peerId: PeerId, reject: boolean}) => {
        state.singleRequestCalls.push(options);
      },
      toggleAllPeerLinkRequestApproval: async(_chatId: ChatId, reject: boolean) => {
        state.bulkRequestCalls.push({reject});
      }
    },
    appChatsManager: {
      getChat: async(chatId: ChatId) => chatId === communityId ? community() : candidateChannel(),
      editTitle: async(chatId: ChatId, title: string) => {
        state.editTitleCalls.push({chatId, title});
      },
      editPhoto: async() => {},
      delete: async() => {}
    },
    appProfileManager: {
      getChatFull: async() => full()
    }
  };
  return managers as unknown as CommunityManagementManagers;
}

function createBridge(): CommunityManagementBridge {
  return {
    renderAvatar: ({target}) => {
      target.textContent = 'E2E avatar';
      return () => target.replaceChildren();
    },
    renderAvatarEditor: ({target}) => {
      target.textContent = 'E2E avatar editor';
      return () => target.replaceChildren();
    },
    renderCommunityList: ({target, communities, onClick}) => {
      target.replaceChildren();
      communities.forEach((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.testid = `community-option-${String(item.id)}`;
        button.textContent = item.title;
        button.addEventListener('click', () => onClick(item));
        target.append(button);
      });
      return () => target.replaceChildren();
    },
    renderPeerList: ({target, props}) => {
      target.replaceChildren();
      props.items.forEach((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.testid = `community-peer-${String(props.getPeerId(item))}`;
        button.textContent = 'E2E peer';
        button.addEventListener('click', (event) => props.onClick?.(item, event as MouseEvent));
        target.append(button);
      });
      return () => target.replaceChildren();
    },
    renderPendingRequest: ({target, request: nextRequest, disabled, onApply}) => {
      target.replaceChildren();
      const add = document.createElement('button');
      add.type = 'button';
      add.dataset.testid = 'community-pending-add';
      add.disabled = disabled;
      add.textContent = 'Add';
      add.addEventListener('click', () => onApply(nextRequest, false));
      const decline = document.createElement('button');
      decline.type = 'button';
      decline.dataset.testid = 'community-pending-decline';
      decline.disabled = disabled;
      decline.textContent = 'Decline';
      decline.addEventListener('click', () => onApply(nextRequest, true));
      target.append(add, decline);
      return () => target.replaceChildren();
    },
    createPeerSelector: (options) => {
      const container = document.createElement('div');
      const section = document.createElement('div');
      const list = document.createElement('div');
      container.dataset.testid = 'community-candidate-selector';
      section.append(list);
      container.append(section);
      options.appendTo.append(container);
      const render = async() => {
        const result = await options.getMoreCustom?.('', () => true);
        result?.result.forEach((nextPeerId) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.testid = `community-candidate-${String(nextPeerId)}`;
          button.textContent = String(nextPeerId);
          button.addEventListener('click', () => {
            void options.onSelect?.(nextPeerId, true, new MouseEvent('click'));
          });
          list.append(button);
        });
      };
      void render();
      return {
        container,
        section: {container: section},
        scrollable: {prepend: (...nodes: Node[]) => list.prepend(...nodes)},
        checkForTriggers: () => {},
        destroy: () => container.remove()
      } as unknown as ReturnType<CommunityManagementBridge['createPeerSelector']>;
    },
    showPendingUndo: ({onCommit}) => onCommit()
  };
}

function createNavigation(state: CommunityManagementE2EState): CommunityNavigation {
  return {
    openCreateCommunity: () => { state.opened.push('create'); },
    openCommunityChatSettings: () => { state.opened.push('settings'); },
    openEditCommunity: () => { state.opened.push('edit'); },
    openAddChatToCommunity: () => { state.opened.push('add-chat'); },
    openNewGroup: async(options) => {
      state.opened.push('new-group');
      await options.onCreate(205 as ChatId);
    },
    openNewChannel: async(options) => {
      state.opened.push('new-channel');
      await options.onCreate(206 as ChatId);
    },
    closeTo: async() => false,
    openAdministrators: () => { state.opened.push('administrators'); },
    openRemovedUsers: () => { state.opened.push('removed'); },
    openPendingRequests: () => { state.opened.push('pending'); },
    openLinkedChat: () => { state.opened.push('linked'); },
    removeLinkedChat: async() => true
  };
}

function createTab(
  host: HTMLElement,
  managers: CommunityManagementManagers,
  state: CommunityManagementE2EState
): CommunityManagementTabBridge {
  const header = document.createElement('div');
  const content = document.createElement('div');
  const scrollable = document.createElement('div');
  scrollable.append(content);
  host.append(header, scrollable);
  const middleware = getMiddleware();
  return {
    header,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host,
    content,
    title: document.createElement('div'),
    scrollable: {container: scrollable} as unknown as CommunityManagementTabBridge['scrollable'],
    middleware: middleware.get(),
    slider: {
      removeTabFromHistory: () => {}
    } as unknown as CommunityManagementTabBridge['slider'],
    managers: managers as unknown as AppManagers
  };
}

export function mountCommunityManagementE2E(kind: CommunityManagementE2EKind) {
  const host = document.createElement('div');
  host.className = 'community-management-e2e-host';
  const target = document.createElement('div');
  host.append(target);
  document.body.append(host);

  let mount: VueMountHandle | undefined;
  const state: CommunityManagementE2EState = {
    kind,
    createCalls: 0,
    editTitleCalls: [],
    modeCalls: [],
    visibilityCalls: [],
    singleRequestCalls: [],
    bulkRequestCalls: [],
    opened: [],
    closed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__communityManagementVueE2E;
    }
  };
  const managers = createManagers(state);
  const tab = createTab(host, managers, state);
  const navigation = createNavigation(state);
  const bridge = createBridge();
  const props = {
    tab,
    managers,
    bridge,
    navigation,
    confirmAll: async() => true,
    payload: {peerId: sourcePeerId}
  };
  let component: Component;
  switch(kind) {
    case 'add-group':
      component = AddGroupToCommunityTab;
      break;
    case 'create':
      component = CreateCommunityTab;
      break;
    case 'settings':
      component = CommunityChatSettingsTab;
      (props as any).payload = {
        communityId,
        peerId: sourcePeerId,
        mode: 'settings',
        initialVisibility: 'visible'
      };
      break;
    case 'edit': {
      component = EditCommunityTab;
      (props as any).payload = {communityId};
      (props as any).initialSnapshot = {community: community(), full: full()} as CommunityEditSnapshot;
      break;
    }
    case 'add-chat':
      component = AddChatToCommunityTab;
      (props as any).payload = {communityId};
      break;
    case 'pending':
      component = CommunityPendingRequestsTab;
      (props as any).payload = {communityId};
      (props as any).initialCommunity = community();
      (props as any).initialState = {
        loaded: true,
        totalCount: 1,
        requests: [request()],
        nextOffset: ''
      } as CommunityPendingRequestsState;
      break;
  }
  mount = mountVue({component, target, props: props as Record<string, unknown>});
  (window as any).__communityManagementVueE2E = state;
  return state;
}
