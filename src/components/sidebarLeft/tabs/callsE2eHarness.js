var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import CallsTab from '@components/sidebarLeft/tabs/calls.vue';
export function mountCallsTabE2E() {
    const middleware = getMiddleware();
    const host = document.createElement('div');
    host.className = 'calls-tab-e2e-host';
    const target = document.createElement('div');
    host.append(target);
    document.body.append(host);
    let mount;
    const bridge = {
        header: document.createElement('div'),
        close: () => true,
        setConfirmationGuard: () => { },
        container: document.createElement('div'),
        content: document.createElement('div'),
        title: document.createElement('div'),
        listenerSetter: undefined,
        middleware: middleware.get(),
        managers: {
            appCallsManager: {
                getCallHistory: () => __awaiter(this, void 0, void 0, function* () { return ({ messages: [], isEnd: true }); })
            }
        },
        scrollable: { onScrolledBottom: undefined }
    };
    mount = mountVue({
        component: CallsTab,
        target,
        props: { tab: bridge }
    });
    const state = {
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
        }
    };
    window.__callsTabVueE2E = state;
    return state;
}
