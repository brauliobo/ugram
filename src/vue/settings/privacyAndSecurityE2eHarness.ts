import type {
  AccountContentSettings,
  AccountPasskeys,
  AccountPassword,
  GlobalPrivacySettings,
  Passkey,
  PrivacyRule,
  WebAuthorization
} from '@layer';
import {mountVue, type VueMountHandle} from '@/vue';
import PrivacyAndSecurityTab from '@components/vueTabs/PrivacyAndSecurityTab.vue';
import type {PrivacyAndSecurityTabBridge} from '@components/vueTabs/privacyAndSecurityBridge';
import type {
  PrivacyAndSecurityManagers,
  PrivacyAndSecurityTabPayload
} from '@components/vueTabs/privacyAndSecurityModel';
import type {PrivacyAndSecurityPrivacyTabId} from '@components/vueTabs/privacyAndSecurityBridge';

type PrivacyAndSecurityE2EState = {
  openedPrivacyTab?: PrivacyAndSecurityPrivacyTabId,
  openedBlockedUsers: boolean,
  openedAutoDelete: boolean,
  savedGlobalSettings: GlobalPrivacySettings[],
  savedContentSettings: boolean[],
  destroyed: boolean,
  getSnapshot: () => {
    privacyRows: number,
    sessionsRows: number,
    newChatsChecked: boolean,
    sensitiveChecked: boolean
  },
  destroy: () => void
};

const appConfig = {
  autoarchive_setting_available: true,
  premium_purchase_blocked: false,
  settings_display_passkeys: true,
  need_age_video_verification: false
} as MTAppConfig;

const globalPrivacy: GlobalPrivacySettings = {
  _: 'globalPrivacySettings',
  pFlags: {
    archive_and_mute_new_noncontact_peers: true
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

const privacyRules: PrivacyRule[] = [{_: 'privacyValueAllowContacts'}];

export function mountPrivacyAndSecurityE2E() {
  const host = document.createElement('div');
  host.className = 'privacy-and-security-e2e-host';
  const header = document.createElement('div');
  header.className = 'privacy-and-security-e2e-header';
  document.body.append(host, header);

  const savedGlobalSettings: GlobalPrivacySettings[] = [];
  const savedContentSettings: boolean[] = [];
  let openedPrivacyTab: PrivacyAndSecurityPrivacyTabId | undefined;
  let openedBlockedUsers = false;
  let openedAutoDelete = false;
  let destroyed = false;
  const mountHandle: {value?: VueMountHandle} = {};

  const state: PrivacyAndSecurityE2EState = {
    openedPrivacyTab,
    openedBlockedUsers,
    openedAutoDelete,
    savedGlobalSettings,
    savedContentSettings,
    destroyed,
    getSnapshot: () => ({
      privacyRows: host.querySelectorAll('[data-testid^="privacy-row-"]').length,
      sessionsRows: host.querySelectorAll('[data-testid^="privacy-row-"]').length,
      newChatsChecked: !!host.querySelector<HTMLInputElement>('[data-testid="privacy-new-chats-toggle"] input')?.checked,
      sensitiveChecked: !!host.querySelector<HTMLInputElement>('[data-testid="privacy-sensitive-toggle"] input')?.checked
    }),
    destroy() {
      if(destroyed) return;
      destroyed = true;
      mountHandle.value?.unmount();
      host.remove();
      header.remove();
      state.destroyed = true;
    }
  };

  const managers: PrivacyAndSecurityManagers = {
    appUsersManager: {
      getBlocked: async() => ({count: 2, peerIds: [11 as PeerId, 12 as PeerId]})
    },
    appSeamlessLoginManager: {
      getWebAuthorizations: async() => [] as WebAuthorization[]
    },
    appAccountManager: {
      getPasskeys: async() => ({
        _: 'account.passkeys',
        passkeys: [] as Passkey[]
      } as AccountPasskeys.accountPasskeys)
    },
    passwordManager: {
      getState: async() => passwordState,
      resendPasswordEmail: (() => Promise.resolve(true)) as PrivacyAndSecurityManagers['passwordManager']['resendPasswordEmail']
    },
    appStateManager: {
      getState: async() => ({
        settings: {passcode: {enabled: false}},
        ageVerification: undefined
      } as unknown as Awaited<ReturnType<PrivacyAndSecurityManagers['appStateManager']['getState']>>)
    },
    appPrivacyManager: {
      getContentSettings: async() => ({
        _: 'account.contentSettings',
        pFlags: {sensitive_can_change: true, sensitive_enabled: false}
      } as unknown as AccountContentSettings.accountContentSettings),
      getDefaultAutoDeletePeriod: async() => 604800,
      getPrivacy: async() => privacyRules,
      setContentSettings: async(settings: {sensitive_enabled?: boolean}) => {
        savedContentSettings.push(!!settings.sensitive_enabled);
      },
      setGlobalPrivacySettings: async(settings: GlobalPrivacySettings) => {
        savedGlobalSettings.push(settings);
        return settings;
      }
    },
    appPaymentsManager: {
      clearSavedInfo: (() => Promise.resolve(true)) as PrivacyAndSecurityManagers['appPaymentsManager']['clearSavedInfo']
    },
    appDraftsManager: {
      clearAllDrafts: async() => {}
    }
  };

  const tab: PrivacyAndSecurityTabBridge = {
    header,
    close: () => true,
    setConfirmationGuard: () => {},
    container: host,
    slider: {} as PrivacyAndSecurityTabBridge['slider'],
    openBlockedUsers(peerIds) {
      openedBlockedUsers = peerIds.length > 0;
      state.openedBlockedUsers = openedBlockedUsers;
    },
    openTwoFactor: () => {},
    openPasskeys: () => {},
    openPasscode: () => {},
    openActiveWebSessions: () => {},
    openAutoDelete: (_period, onSaved) => {
      openedAutoDelete = true;
      state.openedAutoDelete = openedAutoDelete;
      onSaved(172800);
    },
    openChangeLoginEmail: () => {},
    openPrivacy(tabId) {
      openedPrivacyTab = tabId;
      state.openedPrivacyTab = openedPrivacyTab;
    }
  };

  const payload: PrivacyAndSecurityTabPayload = {
    appConfig,
    globalPrivacy,
    webAuthorizations: []
  };

  mountHandle.value = mountVue({
    component: PrivacyAndSecurityTab,
    target: host,
    props: {tab, payload, managers, premium: true}
  });

  (window as any).__privacyAndSecurityVueE2E = state;
  return state;
}
