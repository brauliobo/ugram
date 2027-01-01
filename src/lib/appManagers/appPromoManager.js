import ctx from '@environment/ctx';
import tsNow from '@helpers/tsNow';
import { AppManager } from '@appManagers/manager';
const BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY = 'BIRTHDAY_CONTACTS_TODAY';
const PROMO_DATA_RETRY_INTERVAL = 60 * 60 * 1000;
function getLocalDayKey(date) {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}
function isBirthdayOnDate(birthday, date) {
    return birthday.day === date.getDate() && birthday.month === date.getMonth() + 1;
}
export default class AppPromoManager extends AppManager {
    constructor() {
        super(...arguments);
        this.promoData = { _: 'help.promoDataEmpty', expires: 0 };
        this.myPromoData = { pendingSuggestions: [], dismissedSuggestions: [] };
        this.promoDataLoaded = false;
        this.pendingDismissed = new Set();
        this.dismissedSinceFetch = new Set();
        this.hiddenPromoPeerIds = new Set();
    }
    after() {
        return this.appStateManager.getState().then((state) => {
            this.birthdayContactsDismissedDayKey = state.birthdayContactsDismissedDayKey;
        });
    }
    schedulePromoDataRefetch(timeout) {
        if (this.refetchTimeout)
            return;
        this.refetchTimeout = ctx.setTimeout(() => {
            this.refetchTimeout = undefined;
            void this.getPromoData(true).catch(() => { });
        }, timeout);
    }
    async getPromoData(force = false) {
        if (force && this.promoDataLoaded) {
            this.setPromoData(this.promoData);
        }
        if (!force && this.promoData && this.promoData.expires > tsNow(true)) {
            return this.myPromoData;
        }
        if (this.refetchTimeout) {
            ctx.clearTimeout(this.refetchTimeout);
            this.refetchTimeout = undefined;
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'help.getPromoData',
            processResult: (promoData) => {
                this.promoDataLoaded = true;
                if (promoData._ === 'help.promoData') {
                    this.appPeersManager.saveApiPeers(promoData);
                    for (const suggestion of promoData.dismissed_suggestions) {
                        this.dismissedSinceFetch.delete(suggestion);
                    }
                }
                this.setPromoData(promoData);
                this.schedulePromoDataRefetch(promoData.expires * 1000 - tsNow());
                return this.myPromoData;
            }
        }).catch((err) => {
            this.schedulePromoDataRefetch(PROMO_DATA_RETRY_INTERVAL);
            throw err;
        });
    }
    setPromoData(promoData) {
        this.promoData = promoData;
        const localDayKey = getLocalDayKey(new Date());
        const dismissedSuggestions = new Set([...this.pendingDismissed].filter((suggestion) => (suggestion !== BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY ||
            this.birthdayContactsDismissedDayKey === localDayKey)));
        for (const suggestion of this.dismissedSinceFetch) {
            dismissedSuggestions.add(suggestion);
        }
        if (this.birthdayContactsDismissedDayKey === localDayKey) {
            dismissedSuggestions.add(BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY);
        }
        const pendingSuggestions = [];
        if (promoData._ === 'help.promoData') {
            for (const suggestion of promoData.dismissed_suggestions) {
                dismissedSuggestions.add(suggestion);
            }
            for (const suggestion of promoData.pending_suggestions) {
                if (dismissedSuggestions.has(suggestion))
                    continue;
                pendingSuggestions.push(suggestion);
            }
        }
        const peerId = promoData.peer && this.appPeersManager.getPeerId(promoData.peer);
        const promotion = peerId && !this.isPromoHidden(peerId) ? {
            peerId,
            message: promoData.psa_message,
            proxy: !!promoData.pFlags.proxy
        } : undefined;
        this.myPromoData = {
            promotion,
            pendingSuggestions,
            dismissedSuggestions: [...dismissedSuggestions]
        };
        this.rootScope.dispatchEvent('promo_data_update', this.myPromoData);
    }
    dismissSuggestion(suggestion) {
        if (this.myPromoData.dismissedSuggestions.includes(suggestion))
            return;
        const birthdayDismissedDayKey = suggestion === BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY ?
            getLocalDayKey(new Date()) : undefined;
        this.pendingDismissed.add(suggestion);
        if (birthdayDismissedDayKey) {
            this.birthdayContactsDismissedDayKey = birthdayDismissedDayKey;
            void this.appStateManager.pushToState('birthdayContactsDismissedDayKey', birthdayDismissedDayKey)
                .catch(() => { });
        }
        else {
            this.dismissedSinceFetch.add(suggestion);
        }
        this.setPromoData(this.promoData);
        this.apiManager.invokeApiSingleProcess({
            method: 'help.dismissSuggestion',
            params: { suggestion, peer: { _: 'inputPeerEmpty' } }
        }).then(() => {
            this.pendingDismissed.delete(suggestion);
            this.setPromoData(this.promoData);
        }).catch(() => {
            this.pendingDismissed.delete(suggestion);
            if (suggestion !== BIRTHDAY_CONTACTS_TODAY_SUGGESTION_KEY) {
                this.dismissedSinceFetch.delete(suggestion);
            }
            this.setPromoData(this.promoData);
        });
    }
    // Hide a peer's server promo immediately and restore it if rejected.
    hidePromoData(peerId) {
        const key = String(peerId);
        if (this.hiddenPromoPeerIds.has(key)) {
            return Promise.resolve(true);
        }
        this.hiddenPromoPeerIds.add(key);
        this.setPromoData(this.promoData);
        return this.apiManager.invokeApiSingleProcess({
            method: 'help.hidePromoData',
            params: {
                peer: this.appPeersManager.getInputPeerById(peerId)
            }
        }).then((result) => result, (error) => {
            this.hiddenPromoPeerIds.delete(key);
            this.setPromoData(this.promoData);
            throw error;
        });
    }
    isPromoHidden(peerId) {
        return this.hiddenPromoPeerIds.has(String(peerId));
    }
    isCachedBirthdayNearby(peerId) {
        var _a, _b;
        const now = new Date();
        const nearbyDates = [-1, 0, 1].map((offset) => {
            const date = new Date(now);
            date.setDate(date.getDate() + offset);
            return date;
        });
        const cachedBirthday = peerId.isUser() ?
            (_a = this.appProfileManager.getCachedFullUser(peerId.toUserId())) === null || _a === void 0 ? void 0 : _a.birthday : undefined;
        if (cachedBirthday && nearbyDates.some((date) => isBirthdayOnDate(cachedBirthday, date))) {
            return true;
        }
        if (this.contactBirthdaysDayKey !== getLocalDayKey(now))
            return false;
        return !!((_b = this.contactBirthdaysState) === null || _b === void 0 ? void 0 : _b.contacts.some((contact) => (contact.peerId === peerId && nearbyDates.some((date) => isBirthdayOnDate(contact.birthday, date)))));
    }
    getContactBirthdays(force = false) {
        const dayKey = getLocalDayKey(new Date());
        if (!force && this.contactBirthdaysState && this.contactBirthdaysDayKey === dayKey) {
            return Promise.resolve(this.contactBirthdaysState);
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'contacts.getBirthdays',
            processResult: (result) => {
                var _a;
                const inaccessibleUserIds = new Set(result.users
                    .filter((user) => user._ === 'userEmpty')
                    .map((user) => String(user.id)));
                this.appPeersManager.saveApiPeers(result);
                const now = new Date();
                const yesterdayDate = new Date(now);
                yesterdayDate.setDate(yesterdayDate.getDate() - 1);
                const tomorrowDate = new Date(now);
                tomorrowDate.setDate(tomorrowDate.getDate() + 1);
                const contacts = [];
                const yesterday = [];
                const today = [];
                const tomorrow = [];
                for (const contact of result.contacts) {
                    const userId = contact.contact_id;
                    const user = this.appUsersManager.getUser(userId);
                    if (inaccessibleUserIds.has(String(userId)) || !user || user.pFlags.deleted)
                        continue;
                    this.appProfileManager.modifyCachedFullUser(userId, (userFull) => {
                        const birthday = userFull.birthday;
                        if ((birthday === null || birthday === void 0 ? void 0 : birthday.day) === contact.birthday.day &&
                            birthday.month === contact.birthday.month &&
                            birthday.year === contact.birthday.year) {
                            return false;
                        }
                        userFull.birthday = contact.birthday;
                    });
                    if (user.pFlags.self || userId === this.rootScope.myId ||
                        ((_a = this.appProfileManager.getCachedFullUser(userId)) === null || _a === void 0 ? void 0 : _a.pFlags.blocked)) {
                        continue;
                    }
                    const birthdayContact = {
                        peerId: userId.toPeerId(false),
                        birthday: contact.birthday
                    };
                    contacts.push(birthdayContact);
                    if (isBirthdayOnDate(contact.birthday, yesterdayDate)) {
                        yesterday.push(birthdayContact);
                    }
                    else if (isBirthdayOnDate(contact.birthday, now)) {
                        today.push(birthdayContact);
                    }
                    else if (isBirthdayOnDate(contact.birthday, tomorrowDate)) {
                        tomorrow.push(birthdayContact);
                    }
                }
                this.contactBirthdaysDayKey = getLocalDayKey(now);
                return this.contactBirthdaysState = { contacts, yesterday, today, tomorrow };
            }
        });
    }
}
