import type {
  AccountPassword,
  GlobalPrivacySettings,
  InputPrivacyKey,
  Passkey,
  PrivacyRule,
  WebAuthorization
} from '@layer';
import type {LangPackKey} from '@lib/langPack';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import getPrivacyRulesDetails from '@appManagers/utils/privacy/getPrivacyRulesDetails';
import type {UiManagers} from '@/vue/adapters/managers';

export type PrivacyAndSecurityTabPayload = {
  appConfig: MaybePromise<MTAppConfig>,
  globalPrivacy: MaybePromise<GlobalPrivacySettings>,
  webAuthorizations: MaybePromise<WebAuthorization[]>
};

export type PrivacyAndSecurityManagers = {
  appUsersManager: Pick<UiManagers['appUsersManager'], 'getBlocked'>,
  appSeamlessLoginManager: Pick<UiManagers['appSeamlessLoginManager'], 'getWebAuthorizations'>,
  appAccountManager: Pick<UiManagers['appAccountManager'], 'getPasskeys'>,
  passwordManager: Pick<UiManagers['passwordManager'], 'getState' | 'resendPasswordEmail'>,
  appStateManager: Pick<UiManagers['appStateManager'], 'getState'>,
  appPrivacyManager: Pick<UiManagers['appPrivacyManager'],
    'getContentSettings' | 'getDefaultAutoDeletePeriod' | 'getPrivacy' | 'setContentSettings' | 'setGlobalPrivacySettings'
  >,
  appPaymentsManager: Pick<UiManagers['appPaymentsManager'], 'clearSavedInfo'>,
  appDraftsManager: Pick<UiManagers['appDraftsManager'], 'clearAllDrafts'>
};

export type PrivacyAndSecurityPrivacyRowKey = InputPrivacyKey['_'] | 'new_noncontact_peers_require_premium';

export type PrivacyAndSecurityPrivacyRow = {
  key: PrivacyAndSecurityPrivacyRowKey,
  title: LangPackKey,
  icon: Icon,
  premiumOnly?: boolean,
  global?: boolean
};

export const PRIVACY_AND_SECURITY_ROWS: readonly PrivacyAndSecurityPrivacyRow[] = [
  {key: 'inputPrivacyKeyPhoneNumber', title: 'PrivacyPhoneTitle', icon: 'phone'},
  {key: 'inputPrivacyKeyStatusTimestamp', title: 'LastSeenTitle', icon: 'clock'},
  {key: 'inputPrivacyKeyProfilePhoto', title: 'PrivacyProfilePhotoTitle', icon: 'user'},
  {key: 'inputPrivacyKeyAbout', title: 'Privacy.BioRow', icon: 'info'},
  {key: 'inputPrivacyKeyPhoneCall', title: 'WhoCanCallMe', icon: 'phone'},
  {key: 'inputPrivacyKeyForwards', title: 'PrivacyForwardsTitle', icon: 'forward'},
  {key: 'inputPrivacyKeyChatInvite', title: 'WhoCanAddMe', icon: 'adduser'},
  {key: 'inputPrivacyKeyVoiceMessages', title: 'PrivacyVoiceMessagesTitle', icon: 'message', premiumOnly: true},
  {key: 'new_noncontact_peers_require_premium', title: 'PrivacyMessagesTitle', icon: 'message', premiumOnly: true, global: true},
  {key: 'inputPrivacyKeyBirthday', title: 'Privacy.BirthdayRow', icon: 'calendar'},
  {key: 'inputPrivacyKeyStarGiftsAutoSave', title: 'Privacy.GiftsRow', icon: 'gift', global: true},
  {key: 'inputPrivacyKeySavedMusic', title: 'Privacy.SavedMusicRow', icon: 'music'
  }
];

export type PrivacyAndSecurityPrivacyRowState = {
  langKey: LangPackKey,
  disallowCount: number,
  allowCount: number
};

export type PrivacyAndSecuritySnapshot = {
  loading: boolean,
  loaded: boolean,
  appConfig?: MTAppConfig,
  globalPrivacy?: GlobalPrivacySettings,
  webAuthorizations: WebAuthorization[],
  blockedPeerIds: PeerId[],
  blockedCount: number,
  passwordState?: AccountPassword,
  passkeys: Passkey[],
  passcodeEnabled: boolean,
  autoDeletePeriod?: number,
  privacyCaption?: LangPackKey,
  privacyRows: Partial<Record<PrivacyAndSecurityPrivacyRowKey, PrivacyAndSecurityPrivacyRowState>>,
  newChatsVisible: boolean,
  newChatsEnabled: boolean,
  sensitiveVisible: boolean,
  sensitiveEnabled: boolean,
  sensitiveCanChange: boolean,
  ageVerified: boolean,
  needAgeVerification: boolean
};

export type PrivacyAndSecurityController = {
  getSnapshot: () => PrivacyAndSecuritySnapshot,
  subscribe: (listener: (snapshot: PrivacyAndSecuritySnapshot) => void) => () => void,
  load: () => Promise<void>,
  refreshBlocked: () => Promise<void>,
  refreshWebAuthorizations: () => Promise<void>,
  refreshPrivacyRow: (key: PrivacyAndSecurityPrivacyRowKey) => Promise<void>,
  setGlobalPrivacy: (settings: GlobalPrivacySettings) => void,
  setPasscodeEnabled: (enabled: boolean) => void,
  setPremium: (premium: boolean) => void,
  setNewChatsEnabled: (enabled: boolean) => void,
  setAutoDeletePeriod: (period: number) => void,
  saveNewChats: () => Promise<boolean>,
  setSensitiveEnabled: (enabled: boolean) => Promise<void>,
  addPasskey: (passkey: Passkey) => void,
  dispose: () => void
};

export type PrivacyAndSecurityLoadedData = {
  appConfig: MTAppConfig,
  globalPrivacy: GlobalPrivacySettings,
  webAuthorizations: WebAuthorization[],
  blockedPeerIds: PeerId[],
  blockedCount: number,
  passwordState: AccountPassword,
  passkeys: Passkey[],
  passcodeEnabled: boolean,
  autoDeletePeriod: number,
  contentSettings: Awaited<ReturnType<PrivacyAndSecurityManagers['appPrivacyManager']['getContentSettings']>>,
  ageVerified: boolean
};

const PRIVACY_LABELS: Record<PrivacyType, LangPackKey> = {
  [PrivacyType.Everybody]: 'PrivacySettingsController.Everbody',
  [PrivacyType.Contacts]: 'PrivacySettingsController.MyContacts',
  [PrivacyType.Nobody]: 'PrivacySettingsController.Nobody'
};

const LOADING_ROW: PrivacyAndSecurityPrivacyRowState = {
  langKey: 'Loading',
  disallowCount: 0,
  allowCount: 0
};

export function isPremiumFeaturesHidden(appConfig: MTAppConfig, premium: boolean) {
  return !!appConfig.premium_purchase_blocked && !premium;
}

export function describePrivacyRules(rules: PrivacyRule[]): PrivacyAndSecurityPrivacyRowState {
  const details = getPrivacyRulesDetails(rules);
  let langKey = PRIVACY_LABELS[details.type];
  if(details.type === PrivacyType.Nobody && details.allowMiniApps) {
    langKey = 'PrivacyMiniApps';
  } else if(details.type === PrivacyType.Everybody && details.disallowMiniApps) {
    langKey = 'PrivacyNoMiniApps';
  } else if(details.type === PrivacyType.Contacts && details.allowMiniApps) {
    langKey = 'PrivacyContactsAndMiniApps';
  }

  return {
    langKey,
    disallowCount: details.disallowPeers.users.length + details.disallowPeers.chats.length,
    allowCount: details.allowPeers.users.length + details.allowPeers.chats.length
  };
}

export function describeMessagesPrivacy(
  globalPrivacy: GlobalPrivacySettings,
  premium: boolean
): PrivacyAndSecurityPrivacyRowState {
  let langKey: LangPackKey = PRIVACY_LABELS[PrivacyType.Everybody];
  if(premium && +globalPrivacy.noncontact_peers_paid_stars) {
    langKey = 'PrivacySettingsController.Paid';
  } else if(premium && globalPrivacy.pFlags.new_noncontact_peers_require_premium) {
    langKey = 'Privacy.ContactsAndPremium';
  }

  return {
    langKey,
    disallowCount: 0,
    allowCount: 0
  };
}

export function getPrivacyRowText(
  row: PrivacyAndSecurityPrivacyRowState,
  t: (key: LangPackKey) => string
) {
  const suffix = [
    row.disallowCount ? `-${row.disallowCount}` : '',
    row.allowCount ? `+${row.allowCount}` : ''
  ].filter(Boolean).join(', ');

  return suffix ? `${t(row.langKey)} (${suffix})` : t(row.langKey);
}

export async function loadPrivacyAndSecurityData(
  payload: PrivacyAndSecurityTabPayload,
  managers: PrivacyAndSecurityManagers
): Promise<PrivacyAndSecurityLoadedData> {
  const [appConfig, globalPrivacy, webAuthorizations, blocked, passwordState, appState, autoDeletePeriod, passkeysResult, contentSettings] = await Promise.all([
    Promise.resolve(payload.appConfig),
    Promise.resolve(payload.globalPrivacy),
    Promise.resolve(payload.webAuthorizations),
    managers.appUsersManager.getBlocked(),
    managers.passwordManager.getState(),
    managers.appStateManager.getState(),
    managers.appPrivacyManager.getDefaultAutoDeletePeriod(),
    managers.appAccountManager.getPasskeys(),
    managers.appPrivacyManager.getContentSettings()
  ]);

  return {
    appConfig,
    globalPrivacy,
    webAuthorizations,
    blockedPeerIds: blocked.peerIds,
    blockedCount: blocked.count,
    passwordState,
    passkeys: passkeysResult.passkeys,
    passcodeEnabled: !!appState.settings?.passcode?.enabled,
    autoDeletePeriod,
    contentSettings,
    ageVerified: !!appState.ageVerification
  };
}

export function createPrivacyAndSecurityController(options: {
  payload: PrivacyAndSecurityTabPayload,
  managers: PrivacyAndSecurityManagers,
  premium: boolean
}): PrivacyAndSecurityController {
  let premium = options.premium;
  let disposed = false;
  let loadPromise: Promise<void> | undefined;
  let globalPrivacy: GlobalPrivacySettings | undefined;
  let initialNewChatsEnabled = false;
  const listeners = new Set<(snapshot: PrivacyAndSecuritySnapshot) => void>();
  let snapshot: PrivacyAndSecuritySnapshot = {
    loading: false,
    loaded: false,
    webAuthorizations: [],
    blockedPeerIds: [],
    blockedCount: 0,
    passkeys: [],
    passcodeEnabled: false,
    privacyRows: Object.fromEntries(PRIVACY_AND_SECURITY_ROWS.map(({key}) => [key, LOADING_ROW])),
    newChatsVisible: false,
    newChatsEnabled: false,
    sensitiveVisible: false,
    sensitiveEnabled: false,
    sensitiveCanChange: false,
    ageVerified: false,
    needAgeVerification: false
  };

  const emit = () => {
    if(disposed) return;
    listeners.forEach((listener) => listener(snapshot));
  };

  const update = (next: Partial<PrivacyAndSecuritySnapshot>) => {
    snapshot = {...snapshot, ...next};
    emit();
  };

  const setPrivacyRow = (key: PrivacyAndSecurityPrivacyRowKey, value: PrivacyAndSecurityPrivacyRowState) => {
    update({privacyRows: {...snapshot.privacyRows, [key]: value}});
  };

  const updateGlobalPrivacyRow = () => {
    if(globalPrivacy) {
      setPrivacyRow('new_noncontact_peers_require_premium', describeMessagesPrivacy(globalPrivacy, premium));
    }
  };

  const refreshPrivacyRow = async(key: PrivacyAndSecurityPrivacyRowKey) => {
    if(key === 'new_noncontact_peers_require_premium') {
      updateGlobalPrivacyRow();
      return;
    }

    const rules = await options.managers.appPrivacyManager.getPrivacy(key);
    if(!disposed) setPrivacyRow(key, describePrivacyRules(rules));
  };

  const refreshPrivacyRows = async() => {
    await Promise.all(PRIVACY_AND_SECURITY_ROWS.map(({key}) => refreshPrivacyRow(key)));
  };

  const load = async() => {
    if(loadPromise) return loadPromise;

    update({loading: true});
    loadPromise = loadPrivacyAndSecurityData(options.payload, options.managers).then(async(data) => {
      if(disposed) return;

      globalPrivacy = data.globalPrivacy;
      initialNewChatsEnabled = !!data.globalPrivacy.pFlags.archive_and_mute_new_noncontact_peers;
      update({
        loading: false,
        loaded: true,
        appConfig: data.appConfig,
        globalPrivacy: data.globalPrivacy,
        webAuthorizations: data.webAuthorizations,
        blockedPeerIds: data.blockedPeerIds,
        blockedCount: data.blockedCount,
        passwordState: data.passwordState,
        passkeys: data.passkeys,
        passcodeEnabled: data.passcodeEnabled,
        autoDeletePeriod: data.autoDeletePeriod,
        privacyCaption: isPremiumFeaturesHidden(data.appConfig, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption',
        newChatsVisible: premium || !!data.appConfig.autoarchive_setting_available,
        newChatsEnabled: initialNewChatsEnabled,
        sensitiveVisible: !!data.contentSettings.pFlags.sensitive_can_change,
        sensitiveEnabled: !!data.contentSettings.pFlags.sensitive_enabled,
        sensitiveCanChange: !!data.contentSettings.pFlags.sensitive_can_change,
        ageVerified: data.ageVerified,
        needAgeVerification: !!data.appConfig.need_age_video_verification
      });
      await refreshPrivacyRows();
    }).finally(() => {
      loadPromise = undefined;
    });

    return loadPromise;
  };

  const refreshBlocked = async() => {
    const blocked = await options.managers.appUsersManager.getBlocked();
    if(disposed) return;
    update({blockedPeerIds: blocked.peerIds, blockedCount: blocked.count});
  };

  const refreshWebAuthorizations = async() => {
    const webAuthorizations = await options.managers.appSeamlessLoginManager.getWebAuthorizations();
    if(disposed) return;
    update({webAuthorizations});
  };

  const setGlobalPrivacy = (settings: GlobalPrivacySettings) => {
    globalPrivacy = settings;
    update({globalPrivacy: settings});
    updateGlobalPrivacyRow();
  };

  const saveNewChats = async() => {
    if(!globalPrivacy || snapshot.newChatsEnabled === initialNewChatsEnabled) return false;

    const settings = structuredClone(globalPrivacy);
    settings.pFlags ??= {};
    settings.pFlags.archive_and_mute_new_noncontact_peers = snapshot.newChatsEnabled || undefined;
    const saved = await options.managers.appPrivacyManager.setGlobalPrivacySettings(settings);
    globalPrivacy = saved;
    initialNewChatsEnabled = !!saved.pFlags.archive_and_mute_new_noncontact_peers;
    update({globalPrivacy: saved, newChatsEnabled: initialNewChatsEnabled});
    updateGlobalPrivacyRow();
    return true;
  };

  return {
    getSnapshot: () => snapshot,

    subscribe(listener) {
      listeners.add(listener);
      listener(snapshot);
      return () => listeners.delete(listener);
    },

    load,
    refreshBlocked,
    refreshWebAuthorizations,
    refreshPrivacyRow,
    setGlobalPrivacy,

    setPasscodeEnabled(enabled) {
      update({passcodeEnabled: enabled});
    },

    setPremium(value) {
      premium = value;
      if(snapshot.appConfig) {
        update({
          privacyCaption: isPremiumFeaturesHidden(snapshot.appConfig, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption',
          newChatsVisible: premium || !!snapshot.appConfig.autoarchive_setting_available
        });
        updateGlobalPrivacyRow();
      }
    },

    setNewChatsEnabled(enabled) {
      update({newChatsEnabled: enabled});
    },

    setAutoDeletePeriod(period) {
      update({autoDeletePeriod: period});
    },

    saveNewChats,

    async setSensitiveEnabled(enabled) {
      await options.managers.appPrivacyManager.setContentSettings({sensitive_enabled: enabled});
      if(!disposed) update({sensitiveEnabled: enabled});
    },

    addPasskey(passkey) {
      update({passkeys: [...snapshot.passkeys, passkey]});
    },

    dispose() {
      disposed = true;
      listeners.clear();
    }
  };
}
