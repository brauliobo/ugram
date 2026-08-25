import {mountVue} from '@/vue';
import PrivacyProfilePhotoTab from '@components/vueTabs/PrivacyProfilePhotoTab.vue';

function createEventSource() {
  const listeners = new Map();
  return {
    addEventListener(name, listener) {
      listeners.set(name, listener);
    },
    removeEventListener(name) {
      listeners.delete(name);
    }
  };
}

function createUploadProgress(state) {
  let resolve;
  const progress = new Promise((resolvePromise) => resolve = resolvePromise);
  progress.cancel = () => {
    state.uploadCancelled = true;
    resolve();
  };
  return progress;
}

export function mountPrivacyProfilePhotoE2E() {
  const host = document.createElement('div');
  host.className = 'privacy-profile-photo-e2e-host';
  document.body.append(host);
  const header = document.createElement('div');
  header.className = 'privacy-profile-photo-e2e-header';
  host.append(header);
  const mountTarget = document.createElement('div');
  host.append(mountTarget);
  let mount;

  const state = {
    errors: 0,
    uploadCancelled: false,
    uploadStarted: false,
    destroy() {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete window.__privacyProfilePhotoVueE2E;
    }
  };
  const profileManager = {
    async clearFallbackProfilePhoto() {},
    async getProfile() {
      return {_: 'userFull', fallback_photo: undefined, pFlags: {}};
    }
  };
  const privacyManagers = {
    async getPrivacy() {
      return [{_: 'privacyValueAllowContacts'}];
    },
    async getUserInput() {
      return {_: 'inputUser', user_id: 11, access_hash: 1};
    },
    async setPrivacy() {}
  };
  const tab = {
    close: () => true,
    container: host,
    header,
    openException: () => {},
    setConfirmationGuard: () => {}
  };

  mount = mountVue({
    component: PrivacyProfilePhotoTab,
    props: {
      eventSource: createEventSource(),
      managers: {appProfileManager: profileManager},
      myUserId: 11,
      onError: () => state.errors++,
      privacyManagers,
      tab,
      uploadFallback: ({onUploadStart}) => {
        state.uploadStarted = true;
        onUploadStart(createUploadProgress(state));
      }
    },
    target: mountTarget
  });
  window.__privacyProfilePhotoVueE2E = state;
  return state;
}
