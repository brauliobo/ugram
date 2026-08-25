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
import BotConnectionReviewSuggestion from '@components/vueTabs/BotConnectionReviewSuggestion.vue';
import ChatAutomationPlate from '@/vue/chat/ChatAutomationPlate.vue';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import {createChatAutomationConnectionReviewController} from '@components/vueTabs/chatAutomationConnectionReviewModel';
import {createChatAutomationPlateController} from '@components/chat/chatAutomationPlateModel';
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
    const openedPeers = [];
    const permissionWarnings = [];
    let pickerSelection;
    let closed = false;
    let closeCalls = 0;
    let cancelCalls = 0;
    let mount;
    const state = {
        managerCalls,
        searchCalls,
        pickerCalls,
        openedPeers,
        permissionWarnings,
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
    const navigation = {
        openRecipientsPicker(options, onSelected) {
            pickerCalls.push(options);
            state.pickerCalls = pickerCalls;
            pickerSelection = onSelected;
        },
        openPeer(peerId) {
            openedPeers.push(peerId);
            state.openedPeers = openedPeers;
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
            navigation,
            confirmPermissionWarning: (warningKey) => __awaiter(this, void 0, void 0, function* () {
                permissionWarnings.push(warningKey);
                state.permissionWarnings = permissionWarnings;
                return true;
            }),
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

export function mountChatAutomationReviewE2E() {
    const target = document.createElement('div');
    target.className = 'chat-automation-review-e2e-host';
    Object.assign(target.style, {
        background: 'var(--surface-color, white)',
        inset: '0 auto auto 0',
        position: 'fixed',
        width: '600px',
        zIndex: '99999'
    });
    document.body.append(target);
    const reviewsSource = createObservableSnapshot([
        {botId: 42, device: 'Desktop', location: 'Testland'},
        {botId: 77, device: 'Phone', location: 'Elsewhere'}
    ]);
    const collapsedListeners = new Set();
    let collapsedValue = true;
    const collapsed = () => collapsedValue;
    collapsed.subscribe = (listener) => {
        collapsedListeners.add(listener);
        return () => collapsedListeners.delete(listener);
    };
    const setCollapsed = (next) => {
        collapsedValue = next;
        collapsedListeners.forEach((listener) => listener(next));
    };
    const state = {confirmed: [], rejected: []};
    const removeReview = (botId) => {
        reviewsSource.setSnapshot(reviewsSource.getSnapshot().filter((review) => review.botId !== botId));
    };
    const controller = createChatAutomationConnectionReviewController({
        reviewsSource,
        managers: {
            appBusinessManager: {
                confirmBotConnection: (botId) => __awaiter(this, void 0, void 0, function* () {
                    state.confirmed.push(botId);
                    removeReview(botId);
                    return true;
                }),
                rejectBotConnection: (botId) => __awaiter(this, void 0, void 0, function* () {
                    state.rejected.push(botId);
                    removeReview(botId);
                    return true;
                })
            }
        }
    });
    const mount = mountVue({
        component: BotConnectionReviewSuggestion,
        target,
        props: {collapsed, controller, expand: () => setCollapsed(false)}
    });
    state.destroy = () => {
        controller.dispose();
        mount.unmount();
        target.remove();
        delete window.__chatAutomationReviewVueE2E;
    };
    window.__chatAutomationReviewVueE2E = state;
    return state;
}

export function mountChatAutomationPlateE2E() {
    const middlewareHelper = getMiddleware();
    const target = document.createElement('div');
    target.className = 'chat-automation-plate-e2e-host';
    Object.assign(target.style, {
        background: 'var(--surface-color, white)',
        inset: '300px auto auto 0',
        position: 'fixed',
        width: '600px',
        zIndex: '99999'
    });
    document.body.append(target);
    const state = {toggleCalls: [], removeCalls: [], openedUrls: []};
    const controller = createChatAutomationPlateController({
        managers: {
            appBusinessManager: {
                toggleConnectedBotPaused: (peerId, paused, botId) => {
                    state.toggleCalls.push({peerId, paused, botId});
                    return Promise.resolve();
                },
                disablePeerConnectedBot: (peerId, botId) => {
                    state.removeCalls.push({peerId, botId});
                    return Promise.resolve();
                }
            },
            appProfileManager: {
                refreshPeerSettings: () => Promise.resolve(),
                refreshPeerSettingsIfNeeded: () => Promise.resolve()
            }
        },
        navigation: {openUrl: (url) => state.openedUrls.push(url)}
    });
    controller.set(88..toPeerId(false), {
        _: 'peerSettings',
        pFlags: {business_bot_can_reply: true},
        business_bot_id: 42,
        business_bot_manage_url: 'https://t.me/automation'
    })();
    const mount = mountVue({
        component: ChatAutomationPlate,
        target,
        props: {controller, middleware: middlewareHelper.get()}
    });
    state.destroy = () => {
        controller.dispose();
        mount.unmount();
        middlewareHelper.destroy();
        target.remove();
        delete window.__chatAutomationPlateVueE2E;
    };
    window.__chatAutomationPlateVueE2E = state;
    return state;
}
