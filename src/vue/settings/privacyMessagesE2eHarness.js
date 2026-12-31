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
import PrivacyMessagesTab from '@components/vueTabs/PrivacyMessagesTab.vue';
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
const userPeerId = 11..toPeerId();
const chatPeerId = 42..toPeerId(true);
function createUserInput(userId) {
    return {
        _: 'inputUser',
        user_id: userId,
        access_hash: 1
    };
}
function createPrivacyRules() {
    return [{
            _: 'privacyValueAllowUsers',
            users: [11]
        }, {
            _: 'privacyValueAllowChatParticipants',
            chats: [42]
        }];
}
function createGlobalPrivacySettings() {
    return {
        _: 'globalPrivacySettings',
        pFlags: {},
        noncontact_peers_paid_stars: 250
    };
}
export function mountPrivacyMessagesE2E() {
    const host = document.createElement('div');
    host.className = 'privacy-messages-e2e-host';
    document.body.append(host);
    const header = document.createElement('div');
    header.className = 'privacy-messages-e2e-header';
    host.append(header);
    const mountTarget = document.createElement('div');
    host.append(mountTarget);
    const savedRuleKinds = [];
    const savedChatIds = [];
    const savedUserIds = [];
    let closed = false;
    let exceptionPickerCalls = 0;
    let selectedPeerCount = 2;
    let mount;
    const state = {
        closed,
        exceptionPickerCalls,
        selectedPeerCount,
        savedRuleKinds,
        savedChatIds,
        savedUserIds,
        destroy: () => {
            restoreBackend();
            mount === null || mount === void 0 ? void 0 : mount.unmount();
            mount = undefined;
            host.remove();
            delete window.__privacyMessagesVueE2E;
        }
    };
    const restoreBackend = patchE2eBackend({
        privacy: {
            getPrivacy: async() => createPrivacyRules(),
            getGlobalPrivacySettings: async() => createGlobalPrivacySettings(),
            setGlobalPrivacySettings: async(settings) => {
                state.savedGlobalStars = settings.noncontact_peers_paid_stars;
                state.savedPremiumRequired = !!settings.pFlags.new_noncontact_peers_require_premium;
                return settings;
            },
            setPrivacy: async(_inputKey, rules) => {
                savedRuleKinds.splice(0, savedRuleKinds.length, ...rules.map((rule) => rule._));
                savedChatIds.splice(0, savedChatIds.length, ...rules
                    .filter((rule) => rule._ === 'inputPrivacyValueAllowChatParticipants')
                    .flatMap((rule) => rule.chats.map(Number)));
                savedUserIds.splice(0, savedUserIds.length, ...rules
                    .filter((rule) => rule._ === 'inputPrivacyValueAllowUsers')
                    .flatMap((rule) => rule.users.map((user) => Number(user.user_id))));
            }
        },
        users: {
            resolveUserRef: async(userId) => createUserInput(userId)
        }
    });
    const tab = {
        header,
        close: () => {
            closed = true;
            state.closed = closed;
            return true;
        },
        setConfirmationGuard: () => { },
        container: host,
        openException: (options) => {
            exceptionPickerCalls++;
            state.exceptionPickerCalls = exceptionPickerCalls;
            const nextPeerIds = [userPeerId];
            selectedPeerCount = nextPeerIds.length;
            state.selectedPeerCount = selectedPeerCount;
            options.onSelected(nextPeerIds, new Set);
        },
        onSaved: () => { }
    };
    mount = mountVue({
        component: PrivacyMessagesTab,
        target: mountTarget,
        props: {
            tab,
            premium: true,
            appConfig: {
                stars_paid_message_commission_permille: 100,
                stars_usd_withdraw_rate_x1000: 1000
            }
        }
    });
    window.__privacyMessagesVueE2E = state;
    return state;
}
