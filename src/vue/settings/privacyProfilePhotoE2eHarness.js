import {mountVue} from '@/vue';
import PrivacyProfilePhotoTab from '@components/vueTabs/PrivacyProfilePhotoTab.vue';
import {patchE2eBackend} from '@/vue/settings/e2eBackendPatch';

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
      restoreBackend();
      delete window.__privacyProfilePhotoVueE2E;
    }
  };
  const restoreBackend = patchE2eBackend({
    profile: {
      async clearFallbackProfilePhoto() {},
      async getProfile() {
        return {_: 'userFull', fallback_photo: undefined, pFlags: {}};
      }
    },
    privacy: {
      async getPrivacy() {
        return [{_: 'privacyValueAllowContacts'}];
      },
      async setPrivacy() {}
    },
    users: {
      async resolveUserRef() {
        return {_: 'inputUser', user_id: 11, access_hash: 1};
      }
    }
  });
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
      myUserId: 11,
      onError: () => state.errors++,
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
