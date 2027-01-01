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
export function createPrivacyAndSecurityController(options) {
    let premium = options.premium;
    let disposed = false;
    let loadPromise;
    let globalPrivacy;
    let initialNewChatsEnabled = false;
    const listeners = new Set();
    let snapshot = {
        loading: false,
        webAuthorizations: [],
        blockedPeerIds: [],
        privacyRows: Object.fromEntries(PRIVACY_AND_SECURITY_ROWS.map(({ key }) => [key, LOADING_ROW])),
        newChatsEnabled: false,
        sensitiveVisible: false,
        sensitiveEnabled: false,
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
        catch(error) {
            options.onError(error);
            if (!disposed && snapshot.privacyRows[key] === LOADING_ROW)
                setPrivacyRow(key, { langKey: 'Error.AnError', disallowCount: 0, allowCount: 0 });
        }
    };
    const loadSection = async(feature, read) => {
        if(!backend.supports(feature)) return;
        try {
            const data = await read();
            if(!disposed) update(data);
        } catch(error) {
            if(!disposed) options.onError(error);
        }
    };
    const refreshBlocked = () => loadSection('users.block', async() => {
        const blocked = await backend.users.getBlocked();
        return {blockedPeerIds: blocked.peerIds, blockedCount: blocked.count};
    });
    const refreshWebAuthorizations = () => loadSection('account.webAuth', async() => ({
        webAuthorizations: await backend.account.getWebSessions()
    }));
    const load = () => {
        if(loadPromise) return loadPromise;
        update({loading: true});
        loadPromise = Promise.all([
            refreshBlocked(),
            refreshWebAuthorizations(),
            loadSection('core', async() => {
                const state = await host.state.get();
                return {passcodeEnabled: !!state.settings.passcode?.enabled, ageVerified: !!state.ageVerification};
            }),
            loadSection('core', async() => {
                const availability = await backend.session.getAvailability();
                return {
                    availability,
                    privacyCaption: isPremiumFeaturesHidden(availability, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption',
                    needAgeVerification: !!availability.ageVerification
                };
            }),
            loadSection('privacy.twoFactor', async() => ({passwordState: await backend.privacy.getTwoFactorState()})),
            loadSection('privacy.autoDelete', async() => ({autoDeletePeriod: await backend.privacy.getDefaultAutoDeletePeriod()})),
            loadSection('privacy.contentFilter', async() => {
                const settings = await backend.privacy.getContentSettings();
                return {
                    sensitiveVisible: backend.model.privacy.canChangeSensitive(settings),
                    sensitiveEnabled: backend.model.privacy.isSensitiveEnabled(settings)
                };
            }),
            loadSection('privacy.rules', async() => {
                globalPrivacy = await backend.privacy.getGlobalSettings();
                initialNewChatsEnabled = backend.model.privacy.isArchiveAndMuteNonContacts(globalPrivacy);
                updateGlobalPrivacyRow();
                return {globalPrivacy, newChatsEnabled: initialNewChatsEnabled};
            }),
            ...(backend.supports('privacy.rules') ? PRIVACY_AND_SECURITY_ROWS.map(({key}) => refreshPrivacyRow(key)) : [])
        ]).finally(() => {
            loadPromise = undefined;
            if(!disposed) update({loading: false});
        });
        return loadPromise;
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
                    privacyCaption: isPremiumFeaturesHidden(snapshot.availability, premium) ? 'GroupsAndChannelsHelp' : 'Privacy.MessagesCaption'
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
