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
import ChatAutomationTab from '@components/vueTabs/ChatAutomationTab.vue';
function makeConnectedBot() {
    return {
        _: 'connectedBot',
        bot_id: 42,
        recipients: {
            _: 'businessBotRecipients',
            pFlags: { exclude_selected: true },
            users: [11],
            exclude_users: [22]
        },
        rights: {
            _: 'businessBotRights',
            pFlags: { reply: true, read_messages: true }
        },
        date: 1700000000,
        device: 'Preview Chromium',
        location: 'Testland'
    };
}
export function mountChatAutomationE2E() {
    const middlewareHelper = getMiddleware();
    const middleware = middlewareHelper.get();
    const header = document.createElement('div');
    const target = document.createElement('div');
    const host = document.createElement('div');
    host.className = 'chat-automation-e2e-host';
    host.append(target);
    document.body.append(header, host);
    const managerCalls = [];
    const searchCalls = [];
    const pickerCalls = [];
    let pickerSelection;
    let closed = false;
    let closeCalls = 0;
    let cancelCalls = 0;
    let mount;
    const state = {
        managerCalls,
        searchCalls,
        pickerCalls,
        cancelCalls,
        closeCalls,
        closed,
        confirmClose: false,
        selectRecipients: (peerIds, extras) => pickerSelection === null || pickerSelection === void 0 ? void 0 : pickerSelection(peerIds.map((peerId) => peerId.toPeerId(false)), new Set(extras || [])),
        requestClose: () => __awaiter(this, void 0, void 0, function* () { return true; }),
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            middlewareHelper.destroy();
            host.remove();
            header.remove();
            delete window.__chatAutomationVueE2E;
        }
    };
    const managers = {
        appBusinessManager: {
            searchBusinessBots: (query) => __awaiter(this, void 0, void 0, function* () {
                searchCalls.push(query);
                state.searchCalls = searchCalls;
                return { userIds: [77] };
            }),
            updateConnectedBot: (options) => __awaiter(this, void 0, void 0, function* () {
                managerCalls.push(options);
                state.managerCalls = managerCalls;
            })
        },
        appUsersManager: {
            getUser: (userId) => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'user',
                    id: Number(userId),
                    username: userId === 42 ? 'preview_bot' : 'candidate_bot',
                    pFlags: {}
                });
            })
        }
    };
    const primitives = {
        openRecipientsPicker(options, onSelected) {
            pickerCalls.push(options);
            state.pickerCalls = pickerCalls;
            pickerSelection = onSelected;
        },
        renderBotDialog({ container, userId, onAdd }) {
            const dialog = document.createElement('a');
            dialog.className = 'chatlist-chat';
            dialog.dataset.userId = String(userId);
            dialog.textContent = userId === 42 ? 'Preview bot @preview_bot' : 'Candidate bot @candidate_bot';
            if (onAdd) {
                const add = document.createElement('button');
                add.type = 'button';
                add.dataset.testid = 'chat-automation-add-bot';
                add.textContent = 'Add';
                add.addEventListener('click', onAdd);
                dialog.append(add);
            }
            container.append(dialog);
            return () => dialog.remove();
        }
    };
    let tabGuard;
    const tab = {
        header,
        close: () => {
            closeCalls++;
            closed = true;
            state.closeCalls = closeCalls;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: (guard) => {
            tabGuard = guard;
        },
        container: host,
        middleware
    };
    mount = mountVue({
        component: ChatAutomationTab,
        target,
        props: {
            tab,
            connectedBot: makeConnectedBot(),
            managers,
            primitives,
            confirmPermissionWarning: () => __awaiter(this, void 0, void 0, function* () { return true; }),
            confirmPendingBot: () => __awaiter(this, void 0, void 0, function* () { return state.confirmClose; }),
            confirmUnsaved: () => __awaiter(this, void 0, void 0, function* () {
                cancelCalls++;
                state.cancelCalls = cancelCalls;
                if (!state.confirmClose)
                    throw new Error('preview cancel');
            })
        }
    });
    state.requestClose = () => __awaiter(this, void 0, void 0, function* () {
        if (!tabGuard)
            return true;
        try {
            yield tabGuard();
            return true;
        }
        catch (_a) {
            return false;
        }
    });
    window.__chatAutomationVueE2E = state;
    return state;
}
