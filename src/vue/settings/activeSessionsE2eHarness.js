var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import '@helpers/peerIdPolyfill';
import { mountVue } from '@/vue';
import { getMiddleware } from '@helpers/middleware';
import ActiveSessionsTab from '@components/vueTabs/ActiveSessionsTab.vue';
import ActiveWebSessionsTab from '@components/vueTabs/ActiveWebSessionsTab.vue';
function createAuthorization(hash, current) {
    return {
        _: 'authorization',
        hash,
        app_name: current ? 'Ugram' : 'Telegram Desktop',
        app_version: current ? 'Vue Preview' : '5.0',
        ip: current ? '127.0.0.1' : '192.0.2.10',
        country: current ? 'Local' : 'Testland',
        date_active: 1700000000,
        date_created: 1690000000,
        device_model: current ? 'Preview browser' : 'Desktop',
        system_version: 'Test OS',
        platform: 'Browser',
        pFlags: { current }
    };
}
function createConnectedBot() {
    return {
        _: 'connectedBot',
        bot_id: 73,
        date: 1700000000,
        device: 'Preview browser',
        location: 'Testland'
    };
}
function createWebAuthorization(hash, botId) {
    return {
        _: 'webAuthorization',
        hash,
        bot_id: botId,
        domain: 'preview.example',
        browser: 'Chromium',
        platform: 'Linux',
        ip: '192.0.2.20',
        region: 'Testland',
        date_active: 1700000000,
        date_created: 1690000000
    };
}
function createHost(className) {
    const host = document.createElement('div');
    host.className = className;
    document.body.append(host);
    return host;
}
export function mountActiveSessionsE2E() {
    const middleware = getMiddleware();
    const sessionHost = createHost('active-sessions-e2e-host');
    const webSessionHost = createHost('active-web-sessions-e2e-host');
    const activeSessionResetAuthorizationCalls = [];
    const connectedBotUpdateCalls = [];
    const webResetAuthorizationCalls = [];
    let activeSessionResetAuthorizationsCalls = 0;
    let webResetAuthorizationsCalls = 0;
    let openedConnectedBotId;
    let webCloseCalls = 0;
    let destroyed = false;
    const mounts = {};
    const state = {
        activeSessionResetAuthorizationCalls,
        activeSessionResetAuthorizationsCalls,
        connectedBotUpdateCalls,
        openedConnectedBotId,
        webResetAuthorizationCalls,
        webResetAuthorizationsCalls,
        webCloseCalls,
        destroyed,
        getSnapshot: () => ({
            activeSessionRows: sessionHost.querySelectorAll('[data-testid="active-session-row"]').length,
            activeWebSessionRows: webSessionHost.querySelectorAll('[data-testid="active-web-session-row"]').length,
            activeSessionsContextMenu: !!document.querySelector('#active-sessions-contextmenu'),
            activeWebSessionsClosed: webCloseCalls
        }),
        destroy: () => {
            var _a, _b;
            if (destroyed)
                return;
            destroyed = true;
            (_a = mounts.session) === null || _a === void 0 ? void 0 : _a.unmount();
            (_b = mounts.web) === null || _b === void 0 ? void 0 : _b.unmount();
            middleware.destroy();
            sessionHost.remove();
            webSessionHost.remove();
            state.destroyed = true;
            state.openedConnectedBotId = openedConnectedBotId;
        }
    };
    const activeSessionsManagers = {
        accountManager: {
            resetAuthorization: (hash) => __awaiter(this, void 0, void 0, function* () {
                activeSessionResetAuthorizationCalls.push(String(hash));
                return true;
            }),
            resetAuthorizations: () => __awaiter(this, void 0, void 0, function* () {
                activeSessionResetAuthorizationsCalls++;
                state.activeSessionResetAuthorizationsCalls = activeSessionResetAuthorizationsCalls;
                return true;
            })
        },
        businessManager: {
            updateConnectedBot: (_a) => __awaiter(this, [_a], void 0, function* ({ previousBotId }) {
                connectedBotUpdateCalls.push(String(previousBotId));
            })
        }
    };
    const webSessionsManagers = {
        seamlessLoginManager: {
            resetWebAuthorization: (hash) => __awaiter(this, void 0, void 0, function* () {
                webResetAuthorizationCalls.push(String(hash));
                return true;
            }),
            resetWebAuthorizations: () => __awaiter(this, void 0, void 0, function* () {
                webResetAuthorizationsCalls++;
                state.webResetAuthorizationsCalls = webResetAuthorizationsCalls;
                return true;
            })
        }
    };
    const sessionTab = {
        header: document.createElement('div'),
        close: () => true,
        setConfirmationGuard: () => { },
        container: sessionHost,
        middleware: middleware.get(),
        openConnectedBot: (connectedBot) => {
            openedConnectedBotId = Number(connectedBot.bot_id);
            state.openedConnectedBotId = openedConnectedBotId;
        }
    };
    const webSessionTab = {
        header: document.createElement('div'),
        close: () => {
            webCloseCalls++;
            state.webCloseCalls = webCloseCalls;
            return true;
        },
        setConfirmationGuard: () => { },
        container: webSessionHost,
        middleware: middleware.get()
    };
    mounts.session = mountVue({
        component: ActiveSessionsTab,
        target: sessionHost,
        props: {
            tab: sessionTab,
            authorizations: [createAuthorization(0, true), createAuthorization(11, false)],
            connectedBot: createConnectedBot(),
            managers: activeSessionsManagers
        }
    });
    mounts.web = mountVue({
        component: ActiveWebSessionsTab,
        target: webSessionHost,
        props: {
            tab: webSessionTab,
            authorizations: [createWebAuthorization(21, 91), createWebAuthorization(22, 92)],
            managers: webSessionsManagers
        }
    });
    window.__activeSessionsVueE2E = state;
    return state;
}
