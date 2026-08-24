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
import AdminRecentActionsTab from '@components/vueTabs/AdminRecentActionsTab.vue';
function createLog() {
    return {
        _: 'channelAdminLogEvent',
        id: 1,
        date: 1,
        user_id: 10,
        action: {
            _: 'channelAdminLogEventActionToggleInvites',
            new_value: true
        }
    };
}
function createBridge(state) {
    return {
        isForum: () => false,
        getPeerTitle: () => __awaiter(this, void 0, void 0, function* () { return 'Preview admin'; }),
        formatDate: () => {
            const date = document.createElement('span');
            date.textContent = 'Preview date';
            return date;
        },
        resolveEntry: () => ({
            group: 'messages',
            icon: 'message',
            renderMessage: (target) => {
                target.textContent = 'Invites changed';
                return () => target.replaceChildren();
            },
            renderExpandableContent: (target) => {
                target.textContent = 'Enabled';
                return () => target.replaceChildren();
            }
        }),
        renderPeerTitle: (target) => {
            target.textContent = 'Preview admin';
            return () => target.replaceChildren();
        },
        onParticipantClick: () => {
            state.participantCalls++;
        },
        onViewChat: () => {
            state.viewChatCalls++;
        }
    };
}
function createManagers(state) {
    return {
        appChatsManager: {
            getAdminLogs: (options) => __awaiter(this, void 0, void 0, function* () {
                state.logsCalls++;
                state.lastLogRequest = options;
                return {
                    items: options.search ? [] : [createLog()]
                };
            })
        },
        appProfileManager: {
            getChannelParticipants: () => __awaiter(this, void 0, void 0, function* () {
                return ({
                    count: 1,
                    participants: [{
                            _: 'channelParticipantAdmin',
                            user_id: 10
                        }]
                });
            })
        }
    };
}
export function mountAdminRecentActionsE2E() {
    const host = document.createElement('div');
    host.className = 'admin-recent-actions-e2e-host';
    const target = document.createElement('div');
    const scrollable = document.createElement('div');
    scrollable.style.height = '480px';
    scrollable.style.overflow = 'auto';
    scrollable.append(target);
    host.append(scrollable);
    document.body.append(host);
    let mount;
    const state = {
        logsCalls: 0,
        participantCalls: 0,
        viewChatCalls: 0,
        closed: 0,
        destroy: () => {
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__adminRecentActionsVueE2E;
        }
    };
    const tab = {
        header: document.createElement('div'),
        container: host,
        content: host,
        scrollable: {
            container: scrollable,
            updateThumb: () => { }
        },
        slider: {},
        managers: {},
        close: () => {
            state.closed++;
            return true;
        },
        setConfirmationGuard: () => { }
    };
    mount = mountVue({
        component: AdminRecentActionsTab,
        target,
        props: {
            tab,
            payload: { channelId: 100, isBroadcast: false },
            bridge: createBridge(state),
            managers: createManagers(state)
        }
    });
    document.body.append(tab.header);
    window.__adminRecentActionsVueE2E = state;
    return state;
}
