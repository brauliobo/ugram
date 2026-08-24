var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { mountVue } from '@/vue';
import PrivacyProfilePhotoTab from '@components/vueTabs/PrivacyProfilePhotoTab.vue';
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
    let progress;
    const state = {
        uploadStarted: false,
        uploadCancelled: false,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__privacyProfilePhotoVueE2E;
        }
    };
    const profileManager = {
        getProfile: () => __awaiter(this, void 0, void 0, function* () {
            return ({
                _: 'userFull',
                fallback_photo: undefined,
                pFlags: {}
            });
        }),
        clearFallbackProfilePhoto: () => __awaiter(this, void 0, void 0, function* () { return []; })
    };
    const privacyManagers = {
        getPrivacy: () => __awaiter(this, void 0, void 0, function* () { return [{ _: 'privacyValueAllowContacts' }]; }),
        setPrivacy: () => __awaiter(this, void 0, void 0, function* () { }),
        getUserInput: () => __awaiter(this, void 0, void 0, function* () { return ({ _: 'inputUser', user_id: 11, access_hash: 1 }); })
    };
    const tab = {
        header,
        container: host,
        close: () => true,
        setConfirmationGuard: () => { },
        openException: () => { }
    };
    mount = mountVue({
        component: PrivacyProfilePhotoTab,
        target: mountTarget,
        props: {
            tab,
            managers: { appProfileManager: profileManager },
            privacyManagers,
            uploadFallback: ({ onUploadStart }) => {
                state.uploadStarted = true;
                progress = new Promise(() => { });
                progress.cancel = () => {
                    state.uploadCancelled = true;
                };
                onUploadStart(progress);
            }
        }
    });
    window.__privacyProfilePhotoVueE2E = state;
    return state;
}
