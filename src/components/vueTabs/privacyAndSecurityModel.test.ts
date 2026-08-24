import type {
  AccountContentSettings,
  AccountPasskeys,
  AccountPassword,
  GlobalPrivacySettings,
  Passkey,
  PrivacyRule,
  WebAuthorization
} from '@layer';
import {describe, expect, it, vi} from 'vitest';
import {
  createPrivacyAndSecurityController,
  describeMessagesPrivacy,
  describePrivacyRules,
  getPrivacyRowText,
  isPremiumFeaturesHidden,
  type PrivacyAndSecurityManagers
} from '@components/vueTabs/privacyAndSecurityModel';

const appConfig = {
  autoarchive_setting_available: true,
  premium_purchase_blocked: false,
  settings_display_passkeys: true,
  need_age_video_verification: false
} as MTAppConfig;

const globalPrivacy: GlobalPrivacySettings = {
  _: 'globalPrivacySettings',
  pFlags: {
    archive_and_mute_new_noncontact_peers: true,
    new_noncontact_peers_require_premium: true
  }
};

const passwordState = {
  _: 'account.password',
  pFlags: {has_password: false},
  hint: '',
  email_unconfirmed_pattern: undefined,
  new_algo: {} as never,
  secure_algo: {} as never,
  secure_password: undefined,
  current_algo: {} as never,
  srp_B: undefined,
  srp_id: 0,
  hint_email: undefined,
  login_email_pattern: undefined
} as unknown as AccountPassword;

function createManagers() {
  const savedGlobalSettings: GlobalPrivacySettings[] = [];
  const savedContentSettings: {sensitive_enabled: boolean}[] = [];
  const passkeys: Passkey[] = [];
  const webAuthorizations: WebAuthorization[] = [];
  const rules: PrivacyRule[] = [{
    _: 'privacyValueAllowContacts'
  }, {
    _: 'privacyValueDisallowUsers',
    users: [11]
  } as PrivacyRule];
  const managers: PrivacyAndSecurityManagers = {
    appUsersManager: {
      getBlocked: vi.fn(async() => ({count: 2, peerIds: [11 as PeerId, 12 as PeerId]}))
    },
    appSeamlessLoginManager: {
      getWebAuthorizations: vi.fn(async() => webAuthorizations)
    },
    appAccountManager: {
      getPasskeys: vi.fn(async() => ({
        _: 'account.passkeys',
        passkeys
      } as AccountPasskeys.accountPasskeys))
    },
    passwordManager: {
      getState: vi.fn(async() => passwordState),
      resendPasswordEmail: vi.fn(async() => true) as PrivacyAndSecurityManagers['passwordManager']['resendPasswordEmail']
    },
    appStateManager: {
      getState: vi.fn(async() => ({
        settings: {passcode: {enabled: true}},
        ageVerification: undefined
      } as unknown as Awaited<ReturnType<PrivacyAndSecurityManagers['appStateManager']['getState']>>))
    },
    appPrivacyManager: {
      getContentSettings: vi.fn(async() => ({
        _: 'account.contentSettings',
        pFlags: {
          sensitive_can_change: true,
          sensitive_enabled: false
        }
      } as unknown as AccountContentSettings.accountContentSettings)),
      getDefaultAutoDeletePeriod: vi.fn(async() => 604800),
      getPrivacy: vi.fn(async() => rules),
      setContentSettings: vi.fn(async(settings: {sensitive_enabled?: boolean}) => {
        savedContentSettings.push({sensitive_enabled: !!settings.sensitive_enabled});
      }),
      setGlobalPrivacySettings: vi.fn(async(settings: GlobalPrivacySettings) => {
        savedGlobalSettings.push(settings);
        return settings;
      })
    },
    appPaymentsManager: {
      clearSavedInfo: vi.fn(async() => true) as PrivacyAndSecurityManagers['appPaymentsManager']['clearSavedInfo']
    },
    appDraftsManager: {
      clearAllDrafts: vi.fn(async() => {})
    }
  };

  return {managers, savedGlobalSettings, savedContentSettings};
}

describe('privacy and security model', () => {
  it('describes privacy rules and global message settings without DOM dependencies', () => {
    const row = describePrivacyRules([{
      _: 'privacyValueAllowContacts'
    }, {
      _: 'privacyValueAllowUsers',
      users: [11]
    } as PrivacyRule, {
      _: 'privacyValueDisallowChatParticipants',
      chats: [22]
    } as PrivacyRule]);

    expect(row).toEqual({
      langKey: 'PrivacySettingsController.MyContacts',
      disallowCount: 1,
      allowCount: 1
    });
    expect(getPrivacyRowText(row, (key) => key)).toBe('PrivacySettingsController.MyContacts (-1, +1)');
    expect(describeMessagesPrivacy(globalPrivacy, true).langKey).toBe('Privacy.ContactsAndPremium');
    expect(describeMessagesPrivacy(globalPrivacy, false).langKey).toBe('PrivacySettingsController.Everbody');
    expect(isPremiumFeaturesHidden({...appConfig, premium_purchase_blocked: true}, false)).toBe(true);
  });

  it('loads manager data and saves the new-chat and sensitive-content changes through managers', async() => {
    const {managers, savedGlobalSettings, savedContentSettings} = createManagers();
    const controller = createPrivacyAndSecurityController({
      payload: {
        appConfig,
        globalPrivacy,
        webAuthorizations: []
      },
      managers,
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
    expect(savedContentSettings).toEqual([{sensitive_enabled: true}]);
    controller.setAutoDeletePeriod(172800);
    expect(controller.getSnapshot().autoDeletePeriod).toBe(172800);
    controller.dispose();
  });
});
