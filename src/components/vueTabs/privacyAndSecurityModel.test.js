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
function setupServices() {
    const savedGlobalSettings = [];
    const savedContentSettings = [];
    const webAuthorizations = [];
    const rules = [{
        _: 'privacyValueAllowContacts'
    }, {
        _: 'privacyValueDisallowUsers',
        users: [11]
    }];
    mockBackend({
        users: {
            getBlocked: vi.fn(async() => ({ count: 2, peerIds: [11, 12] }))
        },
        account: {
            getWebAuthorizations: vi.fn(async() => webAuthorizations)
        },
        privacy: {
            getPasswordState: vi.fn(async() => passwordState),
            resendPasswordEmail: vi.fn(async() => true),
            getContentSettings: vi.fn(async() => ({
                _: 'account.contentSettings',
                pFlags: {
                    sensitive_can_change: true,
                    sensitive_enabled: false
                }
            })),
            getDefaultAutoDeletePeriod: vi.fn(async() => 604800),
            getPrivacy: vi.fn(async() => rules),
            setContentSettings: vi.fn(async(settings) => {
                savedContentSettings.push({ sensitive_enabled: !!settings.sensitive_enabled });
            }),
            setGlobalPrivacySettings: vi.fn(async(settings) => {
                savedGlobalSettings.push(settings);
                return settings;
            })
        },
        settings: {
            getState: vi.fn(async() => ({
                settings: { passcode: { enabled: true } },
                ageVerification: undefined
            }))
        },
        payments: {
            clearSavedInfo: vi.fn(async() => true)
        },
        messages: {
            clearAllDrafts: vi.fn(async() => {})
        }
    });
    return { savedGlobalSettings, savedContentSettings };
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
    it('loads service data and saves the new-chat and sensitive-content changes through backend services', async() => {
        const { savedGlobalSettings, savedContentSettings } = setupServices();
        const controller = createPrivacyAndSecurityController({
            payload: {
                appConfig,
                globalPrivacy,
                webAuthorizations: []
            },
            premium: true
        });
        await controller.load();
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
        await expect(controller.saveNewChats()).resolves.toBe(true);
        expect(savedGlobalSettings[0].pFlags.archive_and_mute_new_noncontact_peers).toBeUndefined();
        await controller.setSensitiveEnabled(true);
        expect(savedContentSettings).toEqual([{ sensitive_enabled: true }]);
        controller.setAutoDeletePeriod(172800);
        expect(controller.getSnapshot().autoDeletePeriod).toBe(172800);
        controller.dispose();
    });
});
