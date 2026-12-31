import '@helpers/peerIdPolyfill';
import {getMiddleware} from '@helpers/middleware';
import {mountVue} from '@/vue';
import EditContactTab from '@components/vueTabs/EditContactTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

function createUser(isNew) {
  return {
    _: 'user',
    id: 12,
    access_hash: 1,
    first_name: 'Initial',
    last_name: 'Contact',
    phone: '15551234567',
    pFlags: isNew ? {} : {contact: true}
  };
}

function createAvatarController() {
  const snapshot = {
    color: 'blue',
    error: undefined,
    forum: false,
    hasPhoto: false,
    icon: undefined,
    imageError: false,
    imageUrl: undefined,
    initials: 'IC',
    label: 'Initial Contact',
    loading: false,
    monoforum: false,
    peerId: 12,
    size: 120,
    subscribed: false,
    videoError: undefined,
    videoStartTs: 0,
    videoUrl: undefined
  };
  return {
    dispose() {},
    getSnapshot: () => snapshot,
    imageFailed() {},
    refresh: async() => undefined,
    subscribe: () => () => {},
    update: async() => undefined,
    videoFailed() {}
  };
}

export function mountEditContactE2E(options = {}) {
  const isNew = !!options.isNew;
  const host = document.createElement('div');
  host.className = 'edit-contact-e2e-host';
  const target = document.createElement('div');
  const content = document.createElement('div');
  const header = document.createElement('div');
  const title = document.createElement('div');
  host.append(target, content, header, title);
  document.body.append(host);
  const middlewareHelper = getMiddleware();
  const user = createUser(isNew);
  const state = {
    notifications: 0,
    deleted: 0,
    closed: 0,
    guard: false,
    notices: [],
    note: undefined,
    photos: [],
    added: undefined,
    destroy() {
      restoreBackend();
      mount?.unmount();
      mount = undefined;
      middlewareHelper.destroy();
      host.remove();
      delete window.__editContactVueE2E;
    }
  };
  const restoreBackend = patchE2eBackend({
    users: {
      isContact: async() => !isNew,
      getUser: async() => user,
      addContact: async(userId, firstName, lastName, phone, sharePhone) => {
        state.added = {userId, firstName, lastName, phone, sharePhone: sharePhone ?? null};
      },
      deleteContacts: async() => state.deleted++
    },
    privacy: {
      getPrivacy: async() => isNew ? [{_: 'privacyValueDisallowAll'}] : []
    },
    profile: {
      getProfile: async() => ({
        _: 'userFull',
        id: 12,
        about: '',
        settings: {_: 'peerSettings'},
        pFlags: {},
        note: {_: 'textWithEntities', text: 'Remember this', entities: []}
      }),
      refreshFullPeer: async() => undefined,
      updateUserNote: async(userId, note) => state.note = {userId, note},
      uploadContactProfilePhoto: async() => undefined
    },
    account: {
      isPeerLocalMuted: async() => false,
      isMuted: async() => false
    },
    messages: {
      togglePeerMute: async() => state.notifications++
    }
  });
  const listeners = new Map();
  const eventSource = {
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name) {
      listeners.delete(name);
    }
  };
  const actions = {
    confirmDelete: async() => true,
    confirmResetPhoto: async() => true,
    notify: (key) => state.notices.push(key),
    pickPhoto: ({suggest, onStart, onUploaded, onFinish}) => {
      state.photos.push(suggest ? 'suggest' : 'set');
      onStart?.();
      void Promise.resolve(onUploaded?.()).finally(onFinish);
    },
    suggestBirthday: async() => undefined
  };
  const tab = {
    header,
    content,
    title,
    container: host,
    middlewareHelper,
    close: () => {
      state.closed++;
      return true;
    },
    setConfirmationGuard: (guard) => state.guard = guard
  };
  let mount = mountVue({
    component: EditContactTab,
    target,
    props: {
      actions,
      avatarControllerFactory: createAvatarController,
      eventSource,
      payload: 12..toPeerId(false),
      tab
    }
  });
  window.__editContactVueE2E = state;
  return state;
}
