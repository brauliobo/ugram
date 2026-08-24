import {mountVue, type VueMountHandle} from '@/vue';
import UserPermissionsTab from '@components/vueTabs/UserPermissionsTab.vue';
import type {
  UserPermissionsActions,
  UserPermissionsManagers,
  UserPermissionsPayload,
  UserPermissionsTabBridge
} from '@components/vueTabs/userPermissionsModel';
import type {ChannelParticipant, Chat, ChatAdminRights, ChatBannedRights, User} from '@layer';
import type SidebarSlider from '@components/slider';
import {getMiddleware} from '@helpers/middleware';

type UserPermissionsVueE2EState = {
  chatRestrictionRights?: ChatBannedRights,
  communityAdminRights?: ChatAdminRights,
  chatCloseCalls: number,
  communityCloseCalls: number,
  errors: string[],
  destroy: () => void
};

type UserPermissionsE2EProps = {
  tab: UserPermissionsTabBridge,
  payload: UserPermissionsPayload,
  managers: UserPermissionsManagers,
  myId: PeerId,
  actions: UserPermissionsActions
};

function makeUser(): User.user {
  return {
    _: 'user',
    id: 20,
    pFlags: {},
    first_name: 'Preview',
    last_name: 'Member',
    username: 'preview_member'
  } as User.user;
}

function makeChat(): Chat.channel {
  return {
    _: 'channel',
    id: 10,
    access_hash: 1,
    title: 'Preview group',
    date: 1,
    pFlags: {megagroup: true},
    default_banned_rights: {
      _: 'chatBannedRights',
      until_date: 0,
      pFlags: {}
    }
  } as Chat.channel;
}

function makeCommunity(): Chat.community {
  return {
    _: 'community',
    id: 11,
    access_hash: 1,
    title: 'Preview community',
    date: 1,
    pFlags: {creator: true},
    admin_rights: {
      _: 'chatAdminRights',
      pFlags: {
        change_info: true,
        manage_linked_peers: true,
        ban_users: true,
        add_admins: true
      }
    }
  } as Chat.community;
}

function makeBannedParticipant(): ChannelParticipant.channelParticipantBanned {
  return {
    _: 'channelParticipantBanned',
    pFlags: {},
    peer: {
      _: 'peerUser',
      user_id: 20
    },
    date: 1,
    banned_rights: {
      _: 'chatBannedRights',
      until_date: 0,
      pFlags: {}
    },
    kicked_by: (1 as UserId).toPeerId(false)
  };
}

function makeAdminParticipant(): ChannelParticipant.channelParticipantAdmin {
  return {
    _: 'channelParticipantAdmin',
    pFlags: {can_edit: true},
    user_id: 20,
    promoted_by: 1,
    date: 1,
    rank: 'Preview admin',
    admin_rights: {
      _: 'chatAdminRights',
      pFlags: {
        change_info: true,
        manage_linked_peers: true,
        ban_users: true,
        add_admins: true,
        other: true
      }
    }
  };
}

function makeManagers(
  mode: 'chat' | 'community',
  state: UserPermissionsVueE2EState
): UserPermissionsManagers {
  const chat = mode === 'chat' ? makeChat() : makeCommunity();
  const participant = mode === 'chat' ? makeBannedParticipant() : makeAdminParticipant();
  return {
    appChatsManager: {
      getChat: async() => chat,
      isChannel: async() => mode === 'chat',
      editAdmin: async(_chatId, _participant, rights) => {
        state.communityAdminRights = rights;
        return participant;
      },
      editBanned: async(_chatId, _participant, rights) => {
        state.chatRestrictionRights = rights;
      },
      clearChannelParticipantBannedRights: async() => undefined,
      kickFromChat: async() => undefined,
      toggleJoinRequest: async() => undefined
    },
    appCommunitiesManager: {
      reloadCommunity: async() => undefined
    },
    appUsersManager: {
      getUser: async() => makeUser()
    },
    appPeersManager: {
      isAnyGroup: async() => false
    },
    appProfileManager: {
      getChannelFull: async() => ({guard_bot_id: undefined} as any)
    },
    appMessagesManager: {
      addBotToChat: async() => undefined,
      startBot: async() => undefined
    }
  };
}

function makeTab(host: HTMLElement, close: () => void) {
  const middlewareHelper = getMiddleware();
  const tab: UserPermissionsTabBridge = {
    header: document.createElement('div'),
    title: document.createElement('div'),
    container: host,
    content: host,
    middleware: middlewareHelper.get(),
    slider: {} as SidebarSlider,
    close: () => {
      close();
      return true;
    },
    setConfirmationGuard: () => {},
    managers: {} as UserPermissionsTabBridge['managers']
  };
  return {
    tab,
    destroy: () => middlewareHelper.destroy()
  };
}

function mountMode(
  root: HTMLElement,
  mode: 'chat' | 'community',
  state: UserPermissionsVueE2EState
) {
  const host = document.createElement('div');
  host.className = `user-permissions-e2e-${mode}`;
  const header = document.createElement('div');
  header.className = 'user-permissions-e2e-header';
  const target = document.createElement('div');
  host.append(header, target);
  root.append(host);

  const tabResult = makeTab(host, () => {
    if(mode === 'chat') state.chatCloseCalls++;
    else state.communityCloseCalls++;
  });
  const tab = tabResult.tab;
  tab.header = header;
  const payload: UserPermissionsPayload = mode === 'chat' ? {
    participant: makeBannedParticipant(),
    chatId: 10 as ChatId,
    userId: 20 as UserId
  } : {
    communityId: 11 as ChatId,
    participantId: (20 as UserId).toPeerId(false),
    participant: makeAdminParticipant(),
    editingAdmin: true
  };
  let mount: VueMountHandle | undefined;
  mount = mountVue<UserPermissionsE2EProps>({
    component: UserPermissionsTab,
    target,
    props: {
      tab,
      payload,
      managers: makeManagers(mode, state),
      myId: (1 as UserId).toPeerId(false),
      actions: {
        confirm: async() => undefined,
        limit: async(callback) => callback(),
        onError: (error) => state.errors.push(String(error))
      }
    }
  });

  return () => {
    mount?.unmount();
    mount = undefined;
    tabResult.destroy();
    host.remove();
  };
}

export function mountUserPermissionsE2E() {
  const root = document.createElement('div');
  root.className = 'user-permissions-e2e-root';
  document.body.append(root);
  const state: UserPermissionsVueE2EState = {
    chatCloseCalls: 0,
    communityCloseCalls: 0,
    errors: [],
    destroy: () => {}
  };
  const cleanupChat = mountMode(root, 'chat', state);
  const cleanupCommunity = mountMode(root, 'community', state);
  state.destroy = () => {
    cleanupChat();
    cleanupCommunity();
    root.remove();
    delete (window as any).__userPermissionsVueE2E;
  };
  (window as any).__userPermissionsVueE2E = state;
  return state;
}
