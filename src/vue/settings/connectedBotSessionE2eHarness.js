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
import { getMiddleware } from '@helpers/middleware';
import { mountVue } from '@/vue';
import ConnectedBotSessionTab from '@components/vueTabs/ConnectedBotSessionTab.vue';
function connectedBot(botId = 73, device = 'Preview browser', location = 'Testland') {
    return {
        _: 'connectedBot',
        bot_id: botId,
        date: 1700000000,
        device,
        location
    };
}
function createEventSource() {
    const listeners = new Map();
    const source = {
        addEventListener(name, listener) {
            listeners.set(name, listener);
        },
        removeEventListener(name, listener) {
            if (listeners.get(name) === listener)
                listeners.delete(name);
        },
        dispatch(name, value) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a(value);
        }
    };
    return source;
}
export function mountConnectedBotSessionE2E() {
    const middleware = getMiddleware();
    const eventSource = createEventSource();
    const host = document.createElement('div');
    host.className = 'connected-bot-session-e2e-host';
    const target = document.createElement('div');
    target.className = 'connected-bot-session-e2e-target';
    host.append(target);
    document.body.append(host);
    const managerCalls = [];
    const profileCalls = [];
    let confirmCalls = 0;
    let automationCalls = 0;
    let errorCalls = 0;
    let closeCalls = 0;
    let closed = false;
    let confirmResult = true;
    let updateFailure = false;
    let mount;
    const state = {
        managerCalls,
        confirmCalls,
        automationCalls,
        profileCalls,
        errorCalls,
        closeCalls,
        closed,
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middleware.destroy();
            host.remove();
            delete window.__connectedBotSessionVueE2E;
        },
        dispatchUpdate: (nextConnectedBot) => {
            eventSource.dispatch('chat_automation_update', nextConnectedBot);
        },
        setConfirmResult: (result) => {
            confirmResult = result;
        },
        setUpdateFailure: (value) => {
            updateFailure = value;
        }
    };
    const managers = {
        appBusinessManager: {
            updateConnectedBot: (_a) => __awaiter(this, [_a], void 0, function* ({ previousBotId }) {
                managerCalls.push(String(previousBotId));
                if (updateFailure)
                    throw new Error('preview update failed');
            })
        }
    };
    const navigation = {
        openAutomation: () => {
            automationCalls++;
            state.automationCalls = automationCalls;
        },
        openProfile: (peerId) => {
            profileCalls.push(Number(peerId));
        }
    };
    const tab = {
        header: document.createElement('div'),
        close: () => {
            closeCalls++;
            closed = true;
            state.closeCalls = closeCalls;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: () => { },
        middleware: middleware.get()
    };
    mount = mountVue({
        component: ConnectedBotSessionTab,
        target,
        props: {
            tab,
            connectedBot: connectedBot(),
            navigation,
            managers,
            eventSource,
            botTitle: 'Preview bot',
            botUsername: '@preview_bot',
            confirmTermination: () => __awaiter(this, void 0, void 0, function* () {
                confirmCalls++;
                state.confirmCalls = confirmCalls;
                return confirmResult;
            }),
            onError: () => {
                errorCalls++;
                state.errorCalls = errorCalls;
            }
        }
    });
    window.__connectedBotSessionVueE2E = state;
    return state;
}
