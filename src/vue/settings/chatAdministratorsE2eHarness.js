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
import ChatAdministratorsTab from '@components/vueTabs/ChatAdministratorsTab.vue';
import { getMiddleware } from '@helpers/middleware';
function makeSourceFactories(state) {
    return {
        chat: (_a) => __awaiter(this, [_a], void 0, function* ({ tab }) {
            const participant = {
                _: 'channelParticipantAdmin',
                pFlags: { can_edit: true },
                user_id: 20,
                promoted_by: 1,
                date: 1,
                admin_rights: { _: 'chatAdminRights', pFlags: { change_info: true } }
            };
            let selector;
            const source = {
                canAddAdmins: true,
                antiSpam: {
                    checked: true,
                    disabled: false,
                    toggle: (checked) => __awaiter(this, void 0, void 0, function* () {
                        state.antiSpamCalls.push(checked);
                    })
                },
                createSelector: (options) => {
                    const container = document.createElement('div');
                    container.dataset.testid = 'chat-administrators-selector';
                    const scrollableContainer = document.createElement('div');
                    scrollableContainer.className = 'selector-scrollable';
                    const row = document.createElement('button');
                    row.type = 'button';
                    row.className = 'row row-clickable';
                    row.dataset.peerId = 20..toPeerId(false).toString();
                    row.dataset.testid = 'chat-administrator-row';
                    row.textContent = 'Preview admin';
                    scrollableContainer.append(row);
                    container.append(scrollableContainer);
                    tab.content.append(container);
                    selector = {
                        container,
                        participants: new Map([[20..toPeerId(false), participant]]),
                        scrollable: { container: scrollableContainer },
                        getElementByKey: (key) => {
                            return key === 20..toPeerId(false) ? row : undefined;
                        },
                        renderResultsFunc: (_peerIds, _append) => __awaiter(this, void 0, void 0, function* () { }),
                        deletePeerId: (_peerId) => { },
                        destroy: () => { }
                    };
                    row.addEventListener('click', () => options.onSelect(20..toPeerId(false), false, new MouseEvent('click')));
                    return { selector, loadPromise: Promise.resolve() };
                },
                openAddAdmin: (openPermissions) => {
                    state.addCalls++;
                    openPermissions(participant);
                },
                openPermissions: () => {
                    state.permissionCalls++;
                }
            };
            return source;
        }),
        community: () => __awaiter(this, void 0, void 0, function* () {
            throw new Error('community source is not used in this preview');
        })
    };
}
export function mountChatAdministratorsE2E() {
    const middlewareHelper = getMiddleware();
    const host = document.createElement('div');
    host.className = 'chat-administrators-e2e-host';
    const target = document.createElement('div');
    host.append(target);
    document.body.append(host);
    let mount;
    const state = {
        permissionCalls: 0,
        addCalls: 0,
        antiSpamCalls: [],
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middlewareHelper.destroy();
            host.remove();
            delete window.__chatAdministratorsVueE2E;
        }
    };
    const tab = {
        header: document.createElement('div'),
        container: host,
        content: host,
        middleware: middlewareHelper.get(),
        managers: {},
        slider: {},
        close: () => true,
        setConfirmationGuard: () => { }
    };
    mount = mountVue({
        component: ChatAdministratorsTab,
        target,
        props: {
            tab,
            payload: { chatId: 10 },
            sourceFactories: makeSourceFactories(state)
        }
    });
    window.__chatAdministratorsVueE2E = state;
    return state;
}
