import type {InputFile, UserFull} from '@layer';
import type {CancellablePromise} from '@helpers/cancellablePromise';
import {mountVue, type VueMountHandle} from '@/vue';
import PrivacyProfilePhotoTab from '@components/vueTabs/PrivacyProfilePhotoTab.vue';
import type {PrivacySectionManager} from '@components/privacySectionModel';
import type {PrivacyTabBridge} from '@components/vueTabs/privacyTabsModel';
import type {UiManagers} from '@/vue/adapters/managers';

type PrivacyProfilePhotoE2EState = {
  uploadStarted: boolean,
  uploadCancelled: boolean,
  destroy: () => void
};

type PrivacyProfilePhotoE2EProps = {
  tab: PrivacyTabBridge,
  managers: {
    appProfileManager: Pick<UiManagers['appProfileManager'], 'getProfile' | 'clearFallbackProfilePhoto'>
  },
  privacyManagers: PrivacySectionManager,
  uploadFallback: (options: {
    onUploadStart: (progress: CancellablePromise<InputFile>) => void,
    onUploaded: () => void
  }) => void
};

export function mountPrivacyProfilePhotoE2E() {
  const host = document.createElement('div');
  host.className = 'privacy-profile-photo-e2e-host';
  document.body.append(host);

  const header = document.createElement('div');
  header.className = 'privacy-profile-photo-e2e-header';
  host.append(header);
  const mountTarget = document.createElement('div');
  host.append(mountTarget);

  let mount: VueMountHandle | undefined;
  let progress: CancellablePromise<InputFile> | undefined;
  const state: PrivacyProfilePhotoE2EState = {
    uploadStarted: false,
    uploadCancelled: false,
    destroy() {
      mount?.unmount();
      mount = undefined;
      host.remove();
      delete (window as any).__privacyProfilePhotoVueE2E;
    }
  };

  const profileManager: Pick<UiManagers['appProfileManager'], 'getProfile' | 'clearFallbackProfilePhoto'> = {
    getProfile: async() => ({
      _: 'userFull',
      fallback_photo: undefined,
      pFlags: {}
    } as UserFull.userFull),
    clearFallbackProfilePhoto: async() => []
  };

  const privacyManagers: PrivacySectionManager = {
    getPrivacy: async() => [{_: 'privacyValueAllowContacts'}],
    setPrivacy: async() => {},
    getUserInput: async() => ({_: 'inputUser', user_id: 11, access_hash: 1})
  };

  const tab: PrivacyTabBridge = {
    header,
    container: host,
    close: () => true,
    setConfirmationGuard: () => {},
    openException: () => {}
  };

  mount = mountVue<PrivacyProfilePhotoE2EProps>({
    component: PrivacyProfilePhotoTab,
    target: mountTarget,
    props: {
      tab,
      managers: {appProfileManager: profileManager},
      privacyManagers,
      uploadFallback: ({onUploadStart}) => {
        state.uploadStarted = true;
        progress = new Promise<InputFile>(() => {}) as CancellablePromise<InputFile>;
        progress.cancel = () => {
          state.uploadCancelled = true;
        };
        onUploadStart(progress);
      }
    }
  });

  (window as any).__privacyProfilePhotoVueE2E = state;
  return state;
}
