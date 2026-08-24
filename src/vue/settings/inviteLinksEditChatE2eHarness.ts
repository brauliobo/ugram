import '@helpers/peerIdPolyfill';
import type {Chat, ChatFull, ChatInviteImporter, ExportedChatInvite, User} from '@layer';
import type {AppManagers} from '@lib/managers';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import ChatInviteLinkTab from '@components/vueTabs/ChatInviteLinkTab.vue';
import ChatInviteLinksTab from '@components/vueTabs/ChatInviteLinksTab.vue';
import EditChatInviteLinkTab from '@components/vueTabs/EditChatInviteLinkTab.vue';
import EditChatTab from '@components/vueTabs/EditChatTab.vue';
import type {ChatInvite, ChatInviteLinkManagers, ChatInviteLinkPayload, ChatInviteLinksManagers, ChatInviteLinksPayload} from '@components/vueTabs/inviteLinksModel';
import type {ChatInviteLinkTabBridge, ChatInviteLinksTabBridge} from '@components/vueTabs/inviteLinksModel';
import type {EditChatInviteLinkManagers, EditChatInviteLinkPayload, EditChatInviteLinkTabBridge} from '@components/vueTabs/editChatInviteLinkModel';
import type {EditChatManagers, EditChatPayload, EditChatTabBridge} from '@components/vueTabs/editChatModel';

type FamilyState = {
  createCalls: number,
  editCalls: number,
  revokeCalls: number,
  deleteCalls: number,
  deleteAllCalls: number,
  detailCalls: number,
  peerCalls: number,
  approved: Array<[PeerId, boolean]>,
  exported?: unknown,
  edited?: unknown,
  chatTitleCalls: string[],
  chatAboutCalls: string[],
  openInviteLinksCalls: number,
  closed: number,
  destroy: () => void
};

let mount: VueMountHandle | undefined;
let host: HTMLElement | undefined;

function resetMount() {
  mount?.unmount();
  mount = undefined;
  host?.remove();
  host = undefined;
}

function createTabHost(className: string) {
  resetMount();
  host = document.createElement('div');
  host.className = className;
  const target = document.createElement('div');
  const header = document.createElement('div');
  const content = document.createElement('div');
  const title = document.createElement('div');
  host.append(target, header, content, title);
  document.body.append(host);
  const middleware = getMiddleware();
  return {target, header, content, title, middleware};
}

function tabBase(state: FamilyState, elements: ReturnType<typeof createTabHost>) {
  return {
    header: elements.header,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {},
    container: host!,
    content: elements.content,
    title: elements.title,
    scrollable: {container: elements.content},
    managers: {} as AppManagers,
    middleware: elements.middleware,
    slider: {} as never
  };
}

function createInvite(link: string, title: string, extra: Partial<ExportedChatInvite.chatInviteExported> = {}) {
  return {
    _: 'chatInviteExported',
    link,
    title,
    admin_id: 10,
    date: 100,
    start_date: 100,
    usage: 0,
    usage_limit: 0,
    requested: 0,
    pFlags: {},
    ...extra
  } as ExportedChatInvite.chatInviteExported;
}

function createChat() {
  return {
    _: 'channel',
    id: 77,
    title: 'Preview channel',
    usernames: [{username: 'preview', pFlags: {active: true}}],
    pFlags: {broadcast: true, creator: true},
    admin_rights: {_: 'chatAdminRights', pFlags: {invite_users: true, change_info: true}}
  } as unknown as Chat.channel;
}

function createFull() {
  return {
    _: 'channelFull',
    id: 77,
    about: 'Preview about',
    pFlags: {},
    exported_invite: createInvite('https://t.me/+primary', 'Primary')
  } as unknown as ChatFull.channelFull;
}

function createManagers(state: FamilyState) {
  const first = createInvite('https://t.me/+first', 'First link');
  const second = createInvite('https://t.me/+second', 'Second link');
  const revoked = createInvite('https://t.me/+revoked', 'Revoked link', {pFlags: {revoked: true}});
  const inviteImporter: ChatInviteImporter = {
    _: 'chatInviteImporter',
    user_id: 42,
    date: 120,
    pFlags: {requested: true}
  };
  const user = {
    _: 'user',
    id: 42,
    first_name: 'Ada',
    username: 'ada',
    pFlags: {}
  } as unknown as User;

  const managers = {
    appChatsManager: {
      getChat: async() => createChat(),
      isBroadcast: async() => true,
      hideChatJoinRequest: async(_chatId: ChatId, peerId: PeerId, approved: boolean) => {
        state.approved.push([peerId, approved]);
      },
      editTitle: async(_chatId: ChatId, value: string) => state.chatTitleCalls.push(value),
      editAbout: async(_chatId: ChatId, value: string) => state.chatAboutCalls.push(value),
      toggleForum: async() => {},
      toggleAutotranslation: async() => {},
      toggleSignatures: async() => {},
      togglePreHistoryHidden: async() => {}
    },
    appProfileManager: {
      getChatFull: async() => createFull()
    },
    appChatInvitesManager: {
      getExportedChatInvites: async({revoked: isRevoked}: {revoked?: boolean}) => ({
        _: 'messages.exportedChatInvites' as const,
        count: isRevoked ? 1 : 2,
        invites: isRevoked ? [revoked] : [first, second],
        users: [] as User[]
      }),
      getAdminsWithInvites: async() => ({_: 'messages.chatAdminsWithInvites' as const, admins: [] as any[], users: [] as User[]}),
      getChatInviteImporters: async() => ({
        _: 'messages.chatInviteImporters' as const,
        count: 1,
        importers: [inviteImporter],
        users: [user]
      }),
      exportChatInvite: async({title}: {title?: string}) => {
        state.createCalls++;
        state.exported = createInvite('https://t.me/+created', title || 'Created');
        return state.exported;
      },
      editExportedChatInvite: async({revoked: isRevoked}: {revoked?: boolean}) => {
        if(isRevoked) {
          state.revokeCalls++;
          state.edited = {...first, pFlags: {revoked: true}};
          return {_: 'messages.exportedChatInvite' as const, invite: state.edited, users: [] as User[]};
        }
        state.editCalls++;
        state.edited = {...first, title: 'Edited'};
        return {_: 'messages.exportedChatInvite' as const, invite: state.edited, users: [] as User[]};
      },
      deleteExportedChatInvite: async() => {
        state.deleteCalls++;
      },
      deleteRevokedExportedChatInvites: async() => {
        state.deleteAllCalls++;
      }
    }
  } as unknown as AppManagers;
  return managers;
}

export function mountInviteLinksFamilyE2E() {
  resetMount();
  const state: FamilyState = {
    createCalls: 0,
    editCalls: 0,
    revokeCalls: 0,
    deleteCalls: 0,
    deleteAllCalls: 0,
    detailCalls: 0,
    peerCalls: 0,
    approved: [],
    chatTitleCalls: [],
    chatAboutCalls: [],
    openInviteLinksCalls: 0,
    closed: 0,
    destroy: () => {
      resetMount();
    }
  };
  const elements = createTabHost('invite-links-family-e2e-host');
  const managers = createManagers(state);
  const tab = tabBase(state, elements) as ChatInviteLinksTabBridge;
  const payload: ChatInviteLinksPayload = {chatId: 77 as ChatId};
  mount = mountVue({
    component: ChatInviteLinksTab,
    target: elements.target,
    props: {
      tab,
      payload,
      managers: {
        appChatsManager: managers.appChatsManager,
        appProfileManager: managers.appProfileManager,
        appChatInvitesManager: managers.appChatInvitesManager
      } as unknown as ChatInviteLinksManagers,
      navigation: {
        openInvite: async() => state.detailCalls++,
        openEditor: async() => state.editCalls++,
        createInvite: async() => state.createCalls++
      }
    }
  });
  (window as any).__inviteLinksEditChatVueE2E = state;
  return state;
}

export function mountChatInviteLinkE2E() {
  resetMount();
  const state = (window as any).__inviteLinksEditChatVueE2E as FamilyState;
  const elements = createTabHost('chat-invite-link-e2e-host');
  const managers = createManagers(state);
  const tab = tabBase(state, elements) as ChatInviteLinkTabBridge;
  const payload: ChatInviteLinkPayload = {
    chatId: 77 as ChatId,
    chatInvite: createInvite('https://t.me/+requests', 'Requests', {requested: 1}),
    actions: {
      editLink: async() => {
        state.editCalls++;
      },
      shareLink: async() => {
        state.detailCalls++;
      }
    }
  };
  mount = mountVue({
    component: ChatInviteLinkTab,
    target: elements.target,
    props: {
      tab,
      payload,
      managers: {
        appChatsManager: managers.appChatsManager,
        appChatInvitesManager: managers.appChatInvitesManager
      } as unknown as ChatInviteLinkManagers,
      navigation: {openPeer: async() => state.peerCalls++}
    }
  });
  return state;
}

export function mountEditChatInviteLinkE2E() {
  resetMount();
  const state = (window as any).__inviteLinksEditChatVueE2E as FamilyState;
  const elements = createTabHost('edit-chat-invite-link-e2e-host');
  const managers = createManagers(state);
  const tab = tabBase(state, elements) as EditChatInviteLinkTabBridge;
  const payload: EditChatInviteLinkPayload = {chatId: 77 as ChatId};
  mount = mountVue({
    component: EditChatInviteLinkTab,
    target: elements.target,
    props: {
      tab,
      payload,
      managers: {
        appChatsManager: managers.appChatsManager,
        appChatInvitesManager: managers.appChatInvitesManager
      } as unknown as EditChatInviteLinkManagers,
      onFinish: async(invite: ChatInvite) => {
        state.exported = invite;
      }
    }
  });
  return state;
}

export function mountEditChatE2E() {
  resetMount();
  const state = (window as any).__inviteLinksEditChatVueE2E as FamilyState;
  const elements = createTabHost('edit-chat-e2e-host');
  const managers = createManagers(state);
  const tab = tabBase(state, elements) as EditChatTabBridge;
  const payload: EditChatPayload = {chatId: 77 as ChatId};
  mount = mountVue({
    component: EditChatTab,
    target: elements.target,
    props: {
      tab,
      payload,
      managers: {
        appChatsManager: managers.appChatsManager,
        appProfileManager: managers.appProfileManager
      } as unknown as EditChatManagers,
      navigation: {
        openInviteLinks: async() => state.openInviteLinksCalls++
      }
    }
  });
  return state;
}
