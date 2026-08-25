var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {mountVue} from '@/vue/bootstrap';
let mountHandle;
let unmountSavedAvatar;
let unmountShell;
let unmountFolderReorder;
let unmountIdentityGeometry;
let unmountChatComposer;
let unmountInputFieldMessageAi;
export function mountVueCoexistenceSmoke() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!new URLSearchParams(location.search).has('vueSmoke')) {
            return;
        }
        const {default: VueCoexistenceSmoke} = yield import('@/vue/CoexistenceSmoke.vue');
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
        if(new URLSearchParams(location.search).has('shellSmoke')) {
            const {mountShellE2eHarness} = yield import('@components/shellE2eHarness');
            const shell = mountShellE2eHarness();
            unmountShell = shell.destroy;
        }
        if(new URLSearchParams(location.search).has('folderReorderSmoke')) {
            const {mountFolderReorderE2eHarness} = yield import('@components/folderReorderE2eHarness');
            const folderReorder = mountFolderReorderE2eHarness();
            unmountFolderReorder = folderReorder.destroy;
        }
        if(new URLSearchParams(location.search).has('identityGeometrySmoke')) {
            const {mountIdentityGeometryE2eHarness} = yield import('@components/identityGeometryE2eHarness');
            unmountIdentityGeometry = mountIdentityGeometryE2eHarness();
        }
        if(new URLSearchParams(location.search).has('composerSmoke')) {
            const {mountChatComposerE2eHarness} = yield import('@components/chat/chatComposerE2eHarness');
            unmountChatComposer = mountChatComposerE2eHarness();
        }
        if(new URLSearchParams(location.search).has('inputFieldMessageAiSmoke')) {
            const {mountAiEditorButtonE2eHarness} = yield import('@components/chat/inputState/aiEditorButtonE2eHarness');
            unmountInputFieldMessageAi = mountAiEditorButtonE2eHarness();
        }
        window.addEventListener('beforeunload', () => {
            mountHandle === null || mountHandle === void 0 ? void 0 : mountHandle.unmount();
            mountHandle = undefined;
            unmountSavedAvatar === null || unmountSavedAvatar === void 0 ? void 0 : unmountSavedAvatar();
            unmountSavedAvatar = undefined;
            unmountShell === null || unmountShell === void 0 ? void 0 : unmountShell();
            unmountShell = undefined;
            unmountFolderReorder === null || unmountFolderReorder === void 0 ? void 0 : unmountFolderReorder();
            unmountFolderReorder = undefined;
            unmountIdentityGeometry === null || unmountIdentityGeometry === void 0 ? void 0 : unmountIdentityGeometry();
            unmountIdentityGeometry = undefined;
            unmountChatComposer === null || unmountChatComposer === void 0 ? void 0 : unmountChatComposer();
            unmountChatComposer = undefined;
            unmountInputFieldMessageAi === null || unmountInputFieldMessageAi === void 0 ? void 0 : unmountInputFieldMessageAi();
            unmountInputFieldMessageAi = undefined;
        }, { once: true });
    });
}
