import {PrivacyType} from '@components/privacySectionModel';
import backend from '@backend';
import host from '@/host';
import {PrivacyKeyKind} from '@backend/model';
export const PRIVACY_AND_SECURITY_ROWS = [
    { key: PrivacyKeyKind.PHONE_NUMBER, title: 'PrivacyPhoneTitle', icon: 'phone' },
    { key: PrivacyKeyKind.STATUS_TIMESTAMP, title: 'LastSeenTitle', icon: 'clock', global: true },
    { key: PrivacyKeyKind.PROFILE_PHOTO, title: 'PrivacyProfilePhotoTitle', icon: 'user' },
    { key: PrivacyKeyKind.ABOUT, title: 'Privacy.BioRow', icon: 'info' },
    { key: PrivacyKeyKind.PHONE_CALL, title: 'WhoCanCallMe', icon: 'phone' },
    { key: PrivacyKeyKind.FORWARDS, title: 'PrivacyForwardsTitle', icon: 'forward' },
    { key: PrivacyKeyKind.CHAT_INVITE, title: 'WhoCanAddMe', icon: 'adduser' },
    { key: PrivacyKeyKind.VOICE_MESSAGES, title: 'PrivacyVoiceMessagesTitle', icon: 'message', premiumOnly: true },
    { key: 'new_noncontact_peers_require_premium', title: 'PrivacyMessagesTitle', icon: 'message', premiumOnly: true, global: true },
    { key: PrivacyKeyKind.BIRTHDAY, title: 'Privacy.BirthdayRow', icon: 'calendar' },
    { key: PrivacyKeyKind.STAR_GIFTS_AUTO_SAVE, title: 'Privacy.GiftsRow', icon: 'gift', global: true },
    { key: PrivacyKeyKind.SAVED_MUSIC, title: 'Privacy.SavedMusicRow', icon: 'music'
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
export function isPremiumFeaturesHidden(availability, premium) {
    return !availability.premiumPurchase && !premium;
}
export function describePrivacyRules(rules) {
    const details = backend.model.privacy.rulesDetails(rules);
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
    if (premium && +backend.model.privacy.nonContactPaidStars(globalPrivacy)) {
        langKey = 'PrivacySettingsController.Paid';
    }
    else if(premium && backend.model.privacy.isNewNonContactsRequirePremium(globalPrivacy)) {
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
export async function loadPrivacyAndSecurityData(payload) {
        var _a, _b;
        const [availability, globalPrivacy, webAuthorizations, blocked, passwordState, appState, autoDeletePeriod, contentSettings] = await Promise.all([
            Promise.resolve(payload.availability),
            Promise.resolve(payload.globalPrivacy),
            Promise.resolve(payload.webAuthorizations),
            backend.users.getBlocked(),
            backend.privacy.getTwoFactorState(),
            host.state.get(),
            backend.privacy.getDefaultAutoDeletePeriod(),
            backend.privacy.getContentSettings()
        ]);
        return {
            availability,
            globalPrivacy,
            webAuthorizations,
            blockedPeerIds: blocked.peerIds,
            blockedCount: blocked.count,
            passwordState,
            passcodeEnabled: !!((_b = (_a = appState.settings) === null || _a === void 0 ? void 0 : _a.passcode) === null || _b === void 0 ? void 0 : _b.enabled),
            autoDeletePeriod,
            contentSettings,
            ageVerified: !!appState.ageVerification
        };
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
    const refreshPrivacyRow = async(key) => {
        if (key === 'new_noncontact_peers_require_premium') {
            updateGlobalPrivacyRow();
            return;
        }
        try {
            const rules = await backend.privacy.getRule(key);
            if (!disposed)
                setPrivacyRow(key, describePrivacyRules(rules));
        }
        catch {
            if (!disposed && snapshot.privacyRows[key] === LOADING_ROW)
                setPrivacyRow(key, { langKey: 'Error.AnError', disallowCount: 0, allowCount: 0 });
        }
    };
    const refreshPrivacyRows = async() => {
        await Promise.allSettled(PRIVACY_AND_SECURITY_ROWS.map(({ key }) => refreshPrivacyRow(key)));
    };
    const load = async() => {
        if (loadPromise)
            return loadPromise;
        update({ loading: true });
        loadPromise = loadPrivacyAndSecurityData(options.payload).then(async(data) => {
            if (disposed)
                return;
            globalPrivacy = data.globalPrivacy;
            initialNewChatsEnabled = backend.model.privacy.isArchiveAndMuteNonContacts(data.globalPrivacy);
            update({
                loading: false,
                loaded: true,
                availability: data.availability,
                globalPrivacy: data.globalPrivacy,
                webAuthorizations: data.webAuthorizations,
                blockedPeerIds: data.blockedPeerIds,
                blockedCount: data.blockedCount,
                passwordState: data.passwordState,
                passcodeEnabled: data.passcodeEnabled,
                autoDeletePeriod: data.autoDeletePeriod,
                privacyCaption: isPremiumFeaturesHidden(data.availability, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption',
                newChatsVisible: premium || !!data.availability.autoArchive,
                newChatsEnabled: initialNewChatsEnabled,
                sensitiveVisible: backend.model.privacy.canChangeSensitive(data.contentSettings),
                sensitiveEnabled: backend.model.privacy.isSensitiveEnabled(data.contentSettings),
                sensitiveCanChange: backend.model.privacy.canChangeSensitive(data.contentSettings),
                ageVerified: data.ageVerified,
                needAgeVerification: !!data.availability.ageVerification
            });
            await refreshPrivacyRows();
        }).catch(() => {
            if (!disposed)
                update({ loading: false });
        }).finally(() => {
            loadPromise = undefined;
            if (!disposed && snapshot.loading)
                update({ loading: false });
        });
        return loadPromise;
    };
    const refreshBlocked = async() => {
        try {
            const blocked = await backend.users.getBlocked();
            if (disposed)
                return;
            update({ blockedPeerIds: blocked.peerIds, blockedCount: blocked.count });
        }
        catch {
            // Keep existing blocked count if refresh fails transiently.
        }
    };
    const refreshWebAuthorizations = async() => {
        try {
            const webAuthorizations = await backend.account.getWebSessions();
            if (disposed)
                return;
            update({ webAuthorizations });
        }
        catch {
            // Keep existing authorizations if refresh fails transiently.
        }
    };
    const setGlobalPrivacy = (settings) => {
        globalPrivacy = settings;
        update({ globalPrivacy: settings });
        updateGlobalPrivacyRow();
    };
    const saveNewChats = async() => {
        var _a;
        if (!globalPrivacy || snapshot.newChatsEnabled === initialNewChatsEnabled)
            return false;
        try {
            const settings = backend.model.privacy.applyGlobalSettings(globalPrivacy, {
                archiveAndMuteNonContacts: snapshot.newChatsEnabled
            });
            const saved = await backend.privacy.setGlobalSettings(settings);
            globalPrivacy = saved;
            initialNewChatsEnabled = backend.model.privacy.isArchiveAndMuteNonContacts(saved);
            update({ globalPrivacy: saved, newChatsEnabled: initialNewChatsEnabled });
            updateGlobalPrivacyRow();
            return true;
        }
        catch {
            return false;
        }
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
            update({ passcodeEnabled: enabled });
        },
        setPremium(value) {
            premium = value;
            if (snapshot.availability) {
                update({
                    privacyCaption: isPremiumFeaturesHidden(snapshot.availability, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption',
                    newChatsVisible: premium || !!snapshot.availability.autoArchive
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
        async setSensitiveEnabled(enabled) {
                await backend.privacy.setContentSettings({ sensitiveEnabled: enabled });
                if (!disposed)
                    update({ sensitiveEnabled: enabled });
            },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
