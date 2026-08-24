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
import RemovedUsersTab from '@components/vueTabs/RemovedUsersTab.vue';
export function mountRemovedUsersE2E() {
    const host = document.createElement('div');
    host.className = 'removed-users-e2e-host';
    const target = document.createElement('div');
    const content = document.createElement('div');
    host.append(target, content);
    document.body.append(host);
    const middlewareHelper = getMiddleware();
    let mount;
    const state = {
        addCalls: 0,
        selectorDestroyed: 0,
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middlewareHelper.destroy();
            host.remove();
            delete window.__removedUsersVueE2E;
        }
    };
    const selectorContainer = document.createElement('div');
    const row = document.createElement('div');
    row.dataset.testid = 'removed-user-row';
    row.textContent = 'Removed preview';
    selectorContainer.append(row);
    content.append(selectorContainer);
    const selector = {
        container: selectorContainer,
        scrollable: { container: selectorContainer },
        participants: new Map(),
        destroy: () => {
            state.selectorDestroyed++;
        }
    };
    const sourceFactories = {
        chat: () => __awaiter(this, void 0, void 0, function* () {
            return ({
                canChangePermissions: true,
                caption: 'NoBlockedGroup2',
                createSelector: () => ({ selector, loadPromise: Promise.resolve() }),
                openAddParticipant: () => {
                    state.addCalls++;
                },
                attachSelectorBehavior: () => { }
            });
        }),
        community: () => __awaiter(this, void 0, void 0, function* () {
            throw new Error('community source is not used in this preview');
        })
    };
    const tab = {
        header: document.createElement('div'),
        close: () => true,
        setConfirmationGuard: () => { },
        container: host,
        content,
        middleware: middlewareHelper.get(),
        managers: {},
        slider: {}
    };
    mount = mountVue({
        component: RemovedUsersTab,
        target,
        props: {
            tab,
            payload: { chatId: 10 },
            sourceFactories
        }
    });
    window.__removedUsersVueE2E = state;
    return state;
}
