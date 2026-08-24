import type {PrivacyRule, User, UserFull} from '@layer';
import {getMiddleware} from '@helpers/middleware';
import {mountVue, type VueMountHandle} from '@/vue';
import EditContactTab from '@components/vueTabs/EditContactTab.vue';
import type {AppManagers} from '@lib/managers';
import type {
  EditContactManagers,
  EditContactTabBridge
} from '@components/vueTabs/editContactModel';

type EditContactE2EState = {
  added?: {userId: UserId, firstName: string, lastName: string, phone: string, sharePhone?: boolean},
  notes: number,
  toggles: number,
  deleted: number,
  closed: number,
  destroy: () => void
};

type EditContactE2EProps = {
  tab: EditContactTabBridge,
  payload: PeerId,
  managers: EditContactManagers,
  legacyActions: {
    avatar: {node: HTMLElement}
  }
};

function createUser(): User.user {
  return {
    _: 'user',
    id: 12,
    access_hash: 1,
    first_name: 'Initial',
    last_name: 'Contact',
    phone: '15551234567',
    pFlags: {contact: true}
  } as User.user;
}

export function mountEditContactE2E() {
  const host = document.createElement('div');
  host.className = 'edit-contact-e2e-host';
  document.body.append(host);
  const target = document.createElement('div');
  const content = document.createElement('div');
  const header = document.createElement('div');
  const title = document.createElement('div');
  host.append(target, content, header, title);

  const middlewareHelper = getMiddleware();
  let mount: VueMountHandle | undefined;
  const user = createUser();
  const state: EditContactE2EState = {
    notes: 0,
    toggles: 0,
    deleted: 0,
    closed: 0,
    destroy() {
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete (window as any).__editContactVueE2E;
    }
  };
  const managers = {
    usersManager: {
      isContact: async() => true,
      getUser: async() => user,
      addContact: async(userId: UserId, firstName: string, lastName: string, phone: string, sharePhone?: boolean) => {
        state.added = {userId, firstName, lastName, phone, sharePhone};
      },
      deleteContacts: async() => {
        state.deleted++;
      }
    },
    privacyManager: {
      getPrivacy: async() => [] as PrivacyRule[]
    },
    profileManager: {
      getProfile: async() => ({
        _: 'userFull',
        id: 12,
        about: '',
        settings: {_: 'peerSettings'},
        pFlags: {}
      } as UserFull.userFull),
      refreshFullPeer: async() => {},
      updateUserNote: async() => {
        state.notes++;
      },
      uploadContactProfilePhoto: async() => {}
    },
    notificationsManager: {
      isPeerLocalMuted: () => false,
      isMuted: () => false
    },
    messagesManager: {
      togglePeerMute: async() => {
        state.toggles++;
      }
    }
  } as unknown as EditContactManagers;
  const tab = {
    header,
    content,
    title,
    container: host,
    listenerSetter: undefined,
    middlewareHelper,
    managers: {} as AppManagers,
    slider: {},
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: () => {}
  } as unknown as EditContactTabBridge;

  mount = mountVue<EditContactE2EProps>({
    component: EditContactTab,
    target,
    props: {
      tab,
      payload: (12 as UserId).toPeerId(false),
      managers,
      legacyActions: {
        avatar: {node: document.createElement('div')}
      }
    }
  });
  (window as any).__editContactVueE2E = state;
  return state;
}
