var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import PrivacyType from '@appManagers/utils/privacy/privacyType';
import getPrivacyRulesDetails from '@appManagers/utils/privacy/getPrivacyRulesDetails';
export const PRIVACY_AND_SECURITY_ROWS = [
    { key: 'inputPrivacyKeyPhoneNumber', title: 'PrivacyPhoneTitle', icon: 'phone' },
    { key: 'inputPrivacyKeyStatusTimestamp', title: 'LastSeenTitle', icon: 'clock' },
    { key: 'inputPrivacyKeyProfilePhoto', title: 'PrivacyProfilePhotoTitle', icon: 'user' },
    { key: 'inputPrivacyKeyAbout', title: 'Privacy.BioRow', icon: 'info' },
    { key: 'inputPrivacyKeyPhoneCall', title: 'WhoCanCallMe', icon: 'phone' },
    { key: 'inputPrivacyKeyForwards', title: 'PrivacyForwardsTitle', icon: 'forward' },
    { key: 'inputPrivacyKeyChatInvite', title: 'WhoCanAddMe', icon: 'adduser' },
    { key: 'inputPrivacyKeyVoiceMessages', title: 'PrivacyVoiceMessagesTitle', icon: 'message', premiumOnly: true },
    { key: 'new_noncontact_peers_require_premium', title: 'PrivacyMessagesTitle', icon: 'message', premiumOnly: true, global: true },
    { key: 'inputPrivacyKeyBirthday', title: 'Privacy.BirthdayRow', icon: 'calendar' },
    { key: 'inputPrivacyKeyStarGiftsAutoSave', title: 'Privacy.GiftsRow', icon: 'gift', global: true },
    { key: 'inputPrivacyKeySavedMusic', title: 'Privacy.SavedMusicRow', icon: 'music'
    }
];
const PRIVACY_LABELS = {
    [PrivacyType.Everybody]: 'PrivacySettingsController.Everbody',
    [PrivacyType.Contacts]: 'PrivacySettingsController.MyContacts',
    [PrivacyType.Nobody]: 'PrivacySettingsController.Nobody'
};
const LOADING_ROW = {
    langKey: 'Loading',
    disallowCount: 0,
    allowCount: 0
};
export function isPremiumFeaturesHidden(appConfig, premium) {
    return !!appConfig.premium_purchase_blocked && !premium;
}
export function describePrivacyRules(rules) {
    const details = getPrivacyRulesDetails(rules);
    let langKey = PRIVACY_LABELS[details.type];
    if (details.type === PrivacyType.Nobody && details.allowMiniApps) {
        langKey = 'PrivacyMiniApps';
    }
    else if (details.type === PrivacyType.Everybody && details.disallowMiniApps) {
        langKey = 'PrivacyNoMiniApps';
    }
    else if (details.type === PrivacyType.Contacts && details.allowMiniApps) {
        langKey = 'PrivacyContactsAndMiniApps';
    }
    return {
        langKey,
        disallowCount: details.disallowPeers.users.length + details.disallowPeers.chats.length,
        allowCount: details.allowPeers.users.length + details.allowPeers.chats.length
    };
}
export function describeMessagesPrivacy(globalPrivacy, premium) {
    let langKey = PRIVACY_LABELS[PrivacyType.Everybody];
    if (premium && +globalPrivacy.noncontact_peers_paid_stars) {
        langKey = 'PrivacySettingsController.Paid';
    }
    else if (premium && globalPrivacy.pFlags.new_noncontact_peers_require_premium) {
        langKey = 'Privacy.ContactsAndPremium';
    }
    return {
        langKey,
        disallowCount: 0,
        allowCount: 0
    };
}
export function getPrivacyRowText(row, t) {
    const suffix = [
        row.disallowCount ? `-${row.disallowCount}` : '',
        row.allowCount ? `+${row.allowCount}` : ''
    ].filter(Boolean).join(', ');
    return suffix ? `${t(row.langKey)} (${suffix})` : t(row.langKey);
}
export function loadPrivacyAndSecurityData(payload, managers) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b;
        const [appConfig, globalPrivacy, webAuthorizations, blocked, passwordState, appState, autoDeletePeriod, passkeysResult, contentSettings] = yield Promise.all([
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
            passcodeEnabled: !!((_b = (_a = appState.settings) === null || _a === void 0 ? void 0 : _a.passcode) === null || _b === void 0 ? void 0 : _b.enabled),
            autoDeletePeriod,
            contentSettings,
            ageVerified: !!appState.ageVerification
        };
    });
}
export function createPrivacyAndSecurityController(options) {
    let premium = options.premium;
    let disposed = false;
    let loadPromise;
    let globalPrivacy;
    let initialNewChatsEnabled = false;
    const listeners = new Set();
    let snapshot = {
        loading: false,
        loaded: false,
        webAuthorizations: [],
        blockedPeerIds: [],
        blockedCount: 0,
        passkeys: [],
        passcodeEnabled: false,
        privacyRows: Object.fromEntries(PRIVACY_AND_SECURITY_ROWS.map(({ key }) => [key, LOADING_ROW])),
        newChatsVisible: false,
        newChatsEnabled: false,
        sensitiveVisible: false,
        sensitiveEnabled: false,
        sensitiveCanChange: false,
        ageVerified: false,
        needAgeVerification: false
    };
    const emit = () => {
        if (disposed)
            return;
        listeners.forEach((listener) => listener(snapshot));
    };
    const update = (next) => {
        snapshot = Object.assign(Object.assign({}, snapshot), next);
        emit();
    };
    const setPrivacyRow = (key, value) => {
        update({ privacyRows: Object.assign(Object.assign({}, snapshot.privacyRows), { [key]: value }) });
    };
    const updateGlobalPrivacyRow = () => {
        if (globalPrivacy) {
            setPrivacyRow('new_noncontact_peers_require_premium', describeMessagesPrivacy(globalPrivacy, premium));
        }
    };
    const refreshPrivacyRow = (key) => __awaiter(this, void 0, void 0, function* () {
        if (key === 'new_noncontact_peers_require_premium') {
            updateGlobalPrivacyRow();
            return;
        }
        const rules = yield options.managers.appPrivacyManager.getPrivacy(key);
        if (!disposed)
            setPrivacyRow(key, describePrivacyRules(rules));
    });
    const refreshPrivacyRows = () => __awaiter(this, void 0, void 0, function* () {
        yield Promise.all(PRIVACY_AND_SECURITY_ROWS.map(({ key }) => refreshPrivacyRow(key)));
    });
    const load = () => __awaiter(this, void 0, void 0, function* () {
        if (loadPromise)
            return loadPromise;
        update({ loading: true });
        loadPromise = loadPrivacyAndSecurityData(options.payload, options.managers).then((data) => __awaiter(this, void 0, void 0, function* () {
            if (disposed)
                return;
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
            yield refreshPrivacyRows();
        })).finally(() => {
            loadPromise = undefined;
        });
        return loadPromise;
    });
    const refreshBlocked = () => __awaiter(this, void 0, void 0, function* () {
        const blocked = yield options.managers.appUsersManager.getBlocked();
        if (disposed)
            return;
        update({ blockedPeerIds: blocked.peerIds, blockedCount: blocked.count });
    });
    const refreshWebAuthorizations = () => __awaiter(this, void 0, void 0, function* () {
        const webAuthorizations = yield options.managers.appSeamlessLoginManager.getWebAuthorizations();
        if (disposed)
            return;
        update({ webAuthorizations });
    });
    const setGlobalPrivacy = (settings) => {
        globalPrivacy = settings;
        update({ globalPrivacy: settings });
        updateGlobalPrivacyRow();
    };
    const saveNewChats = () => __awaiter(this, void 0, void 0, function* () {
        var _a;
        if (!globalPrivacy || snapshot.newChatsEnabled === initialNewChatsEnabled)
            return false;
        const settings = structuredClone(globalPrivacy);
        (_a = settings.pFlags) !== null && _a !== void 0 ? _a : (settings.pFlags = {});
        settings.pFlags.archive_and_mute_new_noncontact_peers = snapshot.newChatsEnabled || undefined;
        const saved = yield options.managers.appPrivacyManager.setGlobalPrivacySettings(settings);
        globalPrivacy = saved;
        initialNewChatsEnabled = !!saved.pFlags.archive_and_mute_new_noncontact_peers;
        update({ globalPrivacy: saved, newChatsEnabled: initialNewChatsEnabled });
        updateGlobalPrivacyRow();
        return true;
    });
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
            update({ passcodeEnabled: enabled });
        },
        setPremium(value) {
            premium = value;
            if (snapshot.appConfig) {
                update({
                    privacyCaption: isPremiumFeaturesHidden(snapshot.appConfig, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption',
                    newChatsVisible: premium || !!snapshot.appConfig.autoarchive_setting_available
                });
                updateGlobalPrivacyRow();
            }
        },
        setNewChatsEnabled(enabled) {
            update({ newChatsEnabled: enabled });
        },
        setAutoDeletePeriod(period) {
            update({ autoDeletePeriod: period });
        },
        saveNewChats,
        setSensitiveEnabled(enabled) {
            return __awaiter(this, void 0, void 0, function* () {
                yield options.managers.appPrivacyManager.setContentSettings({ sensitive_enabled: enabled });
                if (!disposed)
                    update({ sensitiveEnabled: enabled });
            });
        },
        addPasskey(passkey) {
            update({ passkeys: [...snapshot.passkeys, passkey] });
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
