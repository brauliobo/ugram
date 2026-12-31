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
import EditTopicTab from '@components/vueTabs/EditTopicTab.vue';
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
export function mountEditTopicE2E() {
    const host = document.createElement('div');
    host.className = 'edit-topic-e2e-host';
    document.body.append(host);
    const target = document.createElement('div');
    host.append(target);
    const header = document.createElement('div');
    host.append(header);
    let mount;
    let closed = 0;
    const state = {
        closed,
        destroy() {
            restoreBackend();
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__editTopicVueE2E;
        }
    };
    const restoreBackend = patchE2eBackend({
        messages: {
            createForumTopic: async(options) => {
                state.created = options;
                return 19;
            },
            editForumTopic: async() => {}
        },
        dialogs: {
            getForumTopic: async() => undefined
        }
    });
    const payload = { peerId: 11 };
    const navigation = {
        openTopic: (peerId, threadId) => __awaiter(this, void 0, void 0, function* () {
            state.opened = { peerId, threadId };
        })
    };
    const tab = {
        header,
        close: () => {
            closed++;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host
    };
    mount = mountVue({
        component: EditTopicTab,
        target,
        props: { tab, payload, navigation }
    });
    window.__editTopicVueE2E = state;
    return state;
}
