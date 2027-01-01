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
import PrivacyAndSecurityTab from '@components/vueTabs/PrivacyAndSecurityTab.vue';
import { patchE2eBackend } from '@/vue/settings/e2eBackendPatch';
const appConfig = {
    autoarchive_setting_available: true,
    premium_purchase_blocked: false,
    settings_display_passkeys: true,
    need_age_video_verification: false
};
const globalPrivacy = {
    _: 'globalPrivacySettings',
    pFlags: {
        archive_and_mute_new_noncontact_peers: true
    }
};
const passwordState = {
    _: 'account.password',
    pFlags: { has_password: false },
    hint: '',
    email_unconfirmed_pattern: undefined,
    new_algo: {},
    secure_algo: {},
    secure_password: undefined,
    current_algo: {},
    srp_B: undefined,
    srp_id: 0,
    hint_email: undefined,
    login_email_pattern: 'm*** @example.com'
};
const privacyRules = [{ _: 'privacyValueAllowContacts' }];
export function mountPrivacyAndSecurityE2E() {
    const host = document.createElement('div');
    host.className = 'privacy-and-security-e2e-host';
    const header = document.createElement('div');
    header.className = 'privacy-and-security-e2e-header';
    document.body.append(host, header);
    const savedGlobalSettings = [];
    const savedContentSettings = [];
    const navigationCalls = [];
    let openedPrivacyTab;
    let openedBlockedUsers = false;
    let openedAutoDelete = false;
    let destroyed = false;
    const mountHandle = {};
    const state = {
        openedPrivacyTab,
        openedBlockedUsers,
        openedAutoDelete,
        savedGlobalSettings,
        savedContentSettings,
        navigationCalls,
        destroyed,
        getSnapshot: () => {
            var _a, _b;
            return ({
                privacyRows: host.querySelectorAll('[data-testid^="privacy-row-"]').length,
                sessionsRows: host.querySelectorAll('[data-testid^="privacy-row-"]').length,
                newChatsChecked: !!((_a = host.querySelector('[data-testid="privacy-new-chats-toggle"] input')) === null || _a === void 0 ? void 0 : _a.checked),
                sensitiveChecked: !!((_b = host.querySelector('[data-testid="privacy-sensitive-toggle"] input')) === null || _b === void 0 ? void 0 : _b.checked)
            });
        },
        destroy() {
            var _a;
            if (destroyed)
                return;
            destroyed = true;
            restoreBackend();
            (_a = mountHandle.value) === null || _a === void 0 ? void 0 : _a.unmount();
            host.remove();
            header.remove();
            state.destroyed = true;
        }
    };
    const restoreBackend = patchE2eBackend({
        users: {
            getBlocked: async() => ({ count: 2, peerIds: [11, 12] })
        },
        account: {
            getWebAuthorizations: async() => [],
            getPasskeys: async() => ({
                _: 'account.passkeys',
                passkeys: [{
                    _: 'passkey',
                    id: 'desktop',
                    name: 'Desktop key',
                    date: 1700000000,
                    last_usage_date: 0
                }]
            }),
            initPasskeyRegistration: () => Promise.resolve({options: {data: '{}'}}),
            registerPasskey: () => Promise.resolve({}),
            deletePasskey: () => Promise.resolve(true)
        },
        privacy: {
            getPasswordState: async() => passwordState,
            resendPasswordEmail: () => Promise.resolve(true),
            getContentSettings: async() => ({
                _: 'account.contentSettings',
                pFlags: { sensitive_can_change: true, sensitive_enabled: false }
            }),
            getDefaultAutoDeletePeriod: async() => 604800,
            getPrivacy: async() => privacyRules,
            setContentSettings: async(settings) => {
                savedContentSettings.push(!!(settings.sensitiveEnabled ?? settings.sensitive_enabled));
            },
            setGlobalPrivacySettings: async(settings) => {
                savedGlobalSettings.push(settings);
                return settings;
            }
        },
        settings: {
            getState: async() => ({
                settings: { passcode: { enabled: false } },
                ageVerification: undefined
            })
        },
        payments: {
            clearSavedInfo: () => Promise.resolve(true)
        },
        messages: {
            clearAllDrafts: async() => {}
        }
    });
    const tab = {
        header,
        close: () => true,
        setConfirmationGuard: () => { },
        container: host,
        slider: {}
    };
    const navigation = {
        createTab(target) {
            const listeners = new Map();
            return {
                eventListener: {
                    addEventListener(event, callback) {
                        listeners.set(event, callback);
                    },
                    removeEventListener(event, callback) {
                        if(listeners.get(event) === callback) listeners.delete(event);
                    }
                },
                open(payload) {
                    navigationCalls.push({target, payload});
                    if(target === 'blockedUsers') {
                        openedBlockedUsers = !!payload.peerIds.length;
                        state.openedBlockedUsers = openedBlockedUsers;
                    }
                    if(target === 'autoDelete') {
                        openedAutoDelete = true;
                        state.openedAutoDelete = true;
                        payload.onSaved(172800);
                    }
                    if(target === 'passkeys') {
                        state.openedPasskeys = true;
                    }
                    if(target.startsWith('privacy')) {
                        openedPrivacyTab = target;
                        state.openedPrivacyTab = target;
                    }
                }
            };
        }
    };
    const payload = {
        appConfig,
        globalPrivacy,
        webAuthorizations: [{_: 'webAuthorization', hash: 1}]
    };
    mountHandle.value = mountVue({
        component: PrivacyAndSecurityTab,
        target: host,
        props: {
            tab,
            payload,
            navigation,
            premium: true,
            actions: {
                openAgeVerification: async () => true,
                openPasskeyDetails: () => { },
                clearSensitiveSpoilers: () => { }
            }
        }
    });
    window.__privacyAndSecurityVueE2E = state;
    return state;
}
