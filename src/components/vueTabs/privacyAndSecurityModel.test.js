var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { describe, expect, it, vi } from 'vitest';
import { createPrivacyAndSecurityController, describeMessagesPrivacy, describePrivacyRules, getPrivacyRowText, isPremiumFeaturesHidden } from '@components/vueTabs/privacyAndSecurityModel';
import {mockBackend} from '@/tests/helpers/mockBackend';
const appConfig = {
    autoarchive_setting_available: true,
    premium_purchase_blocked: false,
    settings_display_passkeys: true,
    need_age_video_verification: false
};
const globalPrivacy = {
    _: 'globalPrivacySettings',
    pFlags: {
        archive_and_mute_new_noncontact_peers: true,
        new_noncontact_peers_require_premium: true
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
    login_email_pattern: undefined
};
function createManagers() {
    const savedGlobalSettings = [];
    const savedContentSettings = [];
    const webAuthorizations = [];
    const rules = [{
            _: 'privacyValueAllowContacts'
        }, {
            _: 'privacyValueDisallowUsers',
            users: [11]
        }];
    const managers = ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, account: {...__m.appSeamlessLoginManager}, privacy: {...__m.passwordManager, ...(__m.passwordManager?.check ? {checkPassword: __m.passwordManager.check} : {}), ...(__m.passwordManager?.getInputCheckPassword ? {buildPasswordCheck: __m.passwordManager.getInputCheckPassword} : {}), ...(__m.passwordManager?.getState ? {getPasswordState: __m.passwordManager.getState} : {}), ...(__m.passwordManager?.requestRecovery ? {requestPasswordRecovery: __m.passwordManager.requestRecovery} : {}), ...(__m.passwordManager?.updateSettings ? {updatePasswordSettings: __m.passwordManager.updateSettings} : {}), ...__m.appPrivacyManager}, settings: {...__m.appStateManager}, payments: {...__m.appPaymentsManager, ...(__m.appPaymentsManager?.getInputInvoiceByPeerId ? {resolveInvoiceByPeer: __m.appPaymentsManager.getInputInvoiceByPeerId} : {}), ...(__m.appPaymentsManager?.getInputInvoiceBySlug ? {resolveInvoiceBySlug: __m.appPaymentsManager.getInputInvoiceBySlug} : {})}, messages: {...__m.appDraftsManager}}); return __m; })({
        appUsersManager: {
            getBlocked: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return ({ count: 2, peerIds: [11, 12] }); }))
        },
        appSeamlessLoginManager: {
            getWebAuthorizations: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return webAuthorizations; }))
        },
        passwordManager: {
            getState: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return passwordState; })),
            resendPasswordEmail: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; }))
        },
        appStateManager: {
            getState: vi.fn(() => __awaiter(this, void 0, void 0, function* () {
                return ({
                    settings: { passcode: { enabled: true } },
                    ageVerification: undefined
                });
            }))
        },
        appPrivacyManager: {
            getContentSettings: vi.fn(() => __awaiter(this, void 0, void 0, function* () {
                return ({
                    _: 'account.contentSettings',
                    pFlags: {
                        sensitive_can_change: true,
                        sensitive_enabled: false
                    }
                });
            })),
            getDefaultAutoDeletePeriod: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return 604800; })),
            getPrivacy: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return rules; })),
            setContentSettings: vi.fn((settings) => __awaiter(this, void 0, void 0, function* () {
                savedContentSettings.push({ sensitive_enabled: !!settings.sensitive_enabled });
            })),
            setGlobalPrivacySettings: vi.fn((settings) => __awaiter(this, void 0, void 0, function* () {
                savedGlobalSettings.push(settings);
                return settings;
            }))
        },
        appPaymentsManager: {
            clearSavedInfo: vi.fn(() => __awaiter(this, void 0, void 0, function* () { return true; }))
        },
        appDraftsManager: {
            clearAllDrafts: vi.fn(() => __awaiter(this, void 0, void 0, function* () { }))
        }
    });
    return { managers, savedGlobalSettings, savedContentSettings };
}
describe('privacy and security model', () => {
    it('describes privacy rules and global message settings without DOM dependencies', () => {
        const row = describePrivacyRules([{
                _: 'privacyValueAllowContacts'
            }, {
                _: 'privacyValueAllowUsers',
                users: [11]
            }, {
                _: 'privacyValueDisallowChatParticipants',
                chats: [22]
            }]);
        expect(row).toEqual({
            langKey: 'PrivacySettingsController.MyContacts',
            disallowCount: 1,
            allowCount: 1
        });
        expect(getPrivacyRowText(row, (key) => key)).toBe('PrivacySettingsController.MyContacts (-1, +1)');
        expect(describeMessagesPrivacy(globalPrivacy, true).langKey).toBe('Privacy.ContactsAndPremium');
        expect(describeMessagesPrivacy(globalPrivacy, false).langKey).toBe('PrivacySettingsController.Everbody');
        expect(isPremiumFeaturesHidden(Object.assign(Object.assign({}, appConfig), { premium_purchase_blocked: true }), false)).toBe(true);
    });
    it('loads manager data and saves the new-chat and sensitive-content changes through managers', () => __awaiter(void 0, void 0, void 0, function* () {
        const { managers, savedGlobalSettings, savedContentSettings } = createManagers();
        const controller = createPrivacyAndSecurityController({
            payload: {
                appConfig,
                globalPrivacy,
                webAuthorizations: []
            },
            managers,
            premium: true
        });
        yield controller.load();
        expect(controller.getSnapshot()).toMatchObject({
            loaded: true,
            blockedCount: 2,
            passcodeEnabled: true,
            autoDeletePeriod: 604800,
            sensitiveVisible: true,
            sensitiveEnabled: false,
            newChatsEnabled: true
        });
        expect(controller.getSnapshot().privacyRows.inputPrivacyKeyPhoneCall).toEqual({
            langKey: 'PrivacySettingsController.MyContacts',
            disallowCount: 1,
            allowCount: 0
        });
        controller.setNewChatsEnabled(false);
        yield expect(controller.saveNewChats()).resolves.toBe(true);
        expect(savedGlobalSettings[0].pFlags.archive_and_mute_new_noncontact_peers).toBeUndefined();
        yield controller.setSensitiveEnabled(true);
        expect(savedContentSettings).toEqual([{ sensitive_enabled: true }]);
        controller.setAutoDeletePeriod(172800);
        expect(controller.getSnapshot().autoDeletePeriod).toBe(172800);
        controller.dispose();
    }));
});
