var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { VueCoexistenceSmoke, mountVue } from '@/vue';
let mountHandle;
let unmountSavedAvatar;
export function mountVueCoexistenceSmoke() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!new URLSearchParams(location.search).has('vueSmoke')) {
            return;
        }
        const host = document.createElement('div');
        host.id = 'vue-coexistence-smoke-host';
        host.dataset.vueMountOwner = 'vue';
        document.body.append(host);
        mountHandle = mountVue({
            component: VueCoexistenceSmoke,
            target: host
        });
        if(new URLSearchParams(location.search).has('avatarSmoke')) {
            const {mountSavedAvatarE2eHarness} = yield import('@components/avatarNewE2eHarness');
            unmountSavedAvatar = mountSavedAvatarE2eHarness();
        }
        window.addEventListener('beforeunload', () => {
            mountHandle === null || mountHandle === void 0 ? void 0 : mountHandle.unmount();
            mountHandle = undefined;
            unmountSavedAvatar === null || unmountSavedAvatar === void 0 ? void 0 : unmountSavedAvatar();
            unmountSavedAvatar = undefined;
        }, { once: true });
    });
}
