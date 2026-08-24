import '@helpers/peerIdPolyfill';
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import PrivateSearchTab from '@components/vueTabs/PrivateSearchTab.vue';
export function mountPrivateSearchE2E() {
    const host = document.createElement('div');
    host.className = 'private-search-e2e-host';
    const target = document.createElement('div');
    const title = document.createElement('div');
    const header = document.createElement('div');
    host.append(header, target, title);
    document.body.append(host);
    const middleware = getMiddleware();
    let mount;
    const state = {
        begins: [],
        resets: 0,
        destroy() {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__privateSearchVueE2E;
        }
    };
    const tab = {
        header,
        title,
        container: host,
        close: () => true,
        setConfirmationGuard: () => { },
        scrollable: {},
        middleware: middleware.get(),
        listenerSetter: {}
    };
    const searchFactory = (_container, _input) => ({
        beginSearch(peerId, threadId, query) {
            state.begins.push({ peerId, threadId, query });
        },
        reset() {
            state.resets++;
        }
    });
    mount = mountVue({
        component: PrivateSearchTab,
        target,
        props: {
            tab,
            payload: {
                peerId: 31,
                threadId: 4,
                query: 'invoice'
            },
            searchFactory,
            openSidebar: () => Promise.resolve()
        }
    });
    window.__privateSearchVueE2E = state;
    return state;
}
