var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import deepEqual from '@helpers/object/deepEqual';
import setBooleanFlag from '@helpers/object/setBooleanFlag';
import { defaultPrivacyRules, MessagesPrivacyOption, privacyRulesInputKey } from '@components/sidebarLeft/tabs/privacy/messages/config';
import { getUserId } from '@components/sidebarLeft/tabs/privacy/messages/utils';
export const DEFAULT_STARS_AMOUNT = 10;
export const starsPerUnits = [
    [10, 1],
    [10, 2],
    [14, 5],
    [10, 10],
    [12, 25],
    [10, 50],
    [15, 100],
    [20, 250],
    [5, 500]
];
export const totalUnits = starsPerUnits.reduce((total, [units]) => total + units, 0);
export function unitsToStars(units) {
    let stars = 0;
    let remainingUnits = units;
    for (const [availableUnits, starsPerUnit] of starsPerUnits) {
        stars += Math.min(remainingUnits, availableUnits) * starsPerUnit;
        remainingUnits -= availableUnits;
        if (remainingUnits <= 0)
            break;
    }
    return stars;
}
export const totalStars = unitsToStars(totalUnits);
export function starsToUnits(stars) {
    let units = 0;
    let remainingStars = stars;
    for (const [availableUnits, starsPerUnit] of starsPerUnits) {
        const unitsInRange = Math.min(availableUnits, Math.floor(remainingStars / starsPerUnit));
        remainingStars -= unitsInRange * starsPerUnit;
        units += unitsInRange;
    }
    return units;
}
export function getStarsRangeState(stars, startFromZero = false) {
    const min = startFromZero ? 0 : 1;
    const units = Math.min(Math.max(starsToUnits(stars), min), totalUnits);
    const normalized = (units - min) / (totalUnits - min);
    return { min, units, normalized };
}
export function calculateStarsCommissionAndWithdrawalPrice(stars, appConfig, { commissionKey = 'stars_paid_message_commission_permille', withdrawRateKey = 'stars_usd_withdraw_rate_x1000' } = {}) {
    const commission = (+appConfig[commissionKey] || 0) / 1000;
    const centsPerStar = (+appConfig[withdrawRateKey] || 0) / 1000;
    return {
        commissionPercents: Math.round(commission * 100),
        willReceiveDollars: Math.max(0.01 * Number(!!stars), Math.round(commission * centsPerStar * stars) / 100)
    };
}
function cloneDraft(draft) {
    return {
        option: draft.option,
        stars: draft.stars,
        chosenPeers: [...draft.chosenPeers]
    };
}
export function getCurrentMessagesPrivacyOption(globalPrivacy, isPremium) {
    if (!isPremium)
        return MessagesPrivacyOption.Everybody;
    if (globalPrivacy.noncontact_peers_paid_stars)
        return MessagesPrivacyOption.Paid;
    if (globalPrivacy.pFlags.new_noncontact_peers_require_premium)
        return MessagesPrivacyOption.ContactsAndPremium;
    return MessagesPrivacyOption.Everybody;
}
export function getAllowedMessagesPeerIds(privacyRules) {
    var _a, _b;
    const users = privacyRules
        .filter((rule) => rule._ === 'privacyValueAllowUsers')
        .flatMap((rule) => rule.users || [])
        .map((user) => user.toPeerId());
    const chats = ((_b = (_a = privacyRules
        .find((rule) => rule._ === 'privacyValueAllowChatParticipants')) === null || _a === void 0 ? void 0 : _a.chats) === null || _b === void 0 ? void 0 : _b.map((chatId) => chatId.toPeerId(true))) || [];
    return [...users, ...chats];
}
export function createMessagesPrivacyDraft(globalPrivacy, privacyRules, isPremium) {
    return {
        option: getCurrentMessagesPrivacyOption(globalPrivacy, isPremium),
        stars: Number(globalPrivacy.noncontact_peers_paid_stars) || undefined,
        chosenPeers: getAllowedMessagesPeerIds(privacyRules)
    };
}
export function getChosenMessagesPeers(chosenPeers) {
    return {
        chats: chosenPeers.filter((peerId) => peerId.isAnyChat()).map((peerId) => peerId.toChatId()),
        users: chosenPeers.filter((peerId) => peerId.isUser())
    };
}
export function createMessagesPrivacyRules(chosenPeers, getUserInput) {
    return __awaiter(this, void 0, void 0, function* () {
        const { chats, users } = getChosenMessagesPeers(chosenPeers);
        const rules = [...defaultPrivacyRules];
        if (chats.length) {
            rules.push({
                _: 'inputPrivacyValueAllowChatParticipants',
                chats
            });
        }
        if (users.length) {
            rules.push({
                _: 'inputPrivacyValueAllowUsers',
                users: yield Promise.all(users.map((userId) => getUserInput(userId)))
            });
        }
        return rules;
    });
}
export class MessagesPrivacyController {
    constructor(options) {
        this.listeners = new Set();
        this.isReady = false;
        this.isSaving = false;
        this.destroyed = false;
        this.initialDraft = {
            option: MessagesPrivacyOption.Everybody,
            chosenPeers: []
        };
        this.draft = {
            option: MessagesPrivacyOption.Everybody,
            chosenPeers: []
        };
        this.managers = options.managers;
        this.isPremium = options.isPremium;
        this.onSaved = options.onSaved;
        this.close = options.close;
        this.ready = this.load();
    }
    subscribe(listener) {
        if (this.destroyed)
            return () => { };
        this.listeners.add(listener);
        listener(this.getSnapshot());
        return () => this.listeners.delete(listener);
    }
    getSnapshot() {
        const isPaid = this.draft.option === MessagesPrivacyOption.Paid;
        const ignoredKeys = isPaid ? [] : ['chosenPeers', 'stars'];
        return {
            ready: this.isReady,
            saving: this.isSaving,
            isPaid,
            hasChanges: !deepEqual(this.draft, this.initialDraft, ignoredKeys),
            draft: cloneDraft(this.draft)
        };
    }
    setPremium(isPremium) {
        if (this.destroyed || this.isPremium === isPremium)
            return;
        this.isPremium = isPremium;
        if (this.isReady && this.globalPrivacy) {
            const option = getCurrentMessagesPrivacyOption(this.globalPrivacy, isPremium);
            this.draft = Object.assign(Object.assign({}, this.draft), { option });
            this.initialDraft = Object.assign(Object.assign({}, this.initialDraft), { option });
            this.emit();
        }
    }
    setOption(option) {
        if (this.destroyed || (!this.isPremium && option !== MessagesPrivacyOption.Everybody))
            return false;
        this.draft = Object.assign(Object.assign({}, this.draft), { option, stars: option === MessagesPrivacyOption.Paid ? this.draft.stars || DEFAULT_STARS_AMOUNT : this.draft.stars });
        this.emit();
        return true;
    }
    setStars(stars) {
        if (this.destroyed)
            return;
        this.draft = Object.assign(Object.assign({}, this.draft), { stars });
        this.emit();
    }
    setChosenPeers(chosenPeers) {
        if (this.destroyed)
            return;
        this.draft = Object.assign(Object.assign({}, this.draft), { chosenPeers: [...chosenPeers] });
        this.emit();
    }
    save() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (this.destroyed || !this.isReady || this.isSaving || !this.getSnapshot().hasChanges || !this.globalPrivacy)
                return false;
            this.isSaving = true;
            this.emit();
            try {
                const settings = structuredClone(this.globalPrivacy);
                settings.noncontact_peers_paid_stars = this.draft.option === MessagesPrivacyOption.Paid ? this.draft.stars : 0;
                (_a = settings.pFlags) !== null && _a !== void 0 ? _a : (settings.pFlags = {});
                setBooleanFlag(settings.pFlags, 'new_noncontact_peers_require_premium', this.draft.option === MessagesPrivacyOption.ContactsAndPremium);
                const globalPromise = Promise.resolve(this.managers.setGlobalPrivacySettings(settings));
                this.onSaved(globalPromise);
                const privacyPromise = this.draft.option === MessagesPrivacyOption.Paid ?
                    this.savePrivacyRules() :
                    Promise.resolve();
                yield Promise.all([globalPromise, privacyPromise]);
                this.globalPrivacy = settings;
                this.initialDraft = cloneDraft(this.draft);
                this.close();
                return true;
            }
            finally {
                this.isSaving = false;
                this.emit();
            }
        });
    }
    destroy() {
        if (this.destroyed)
            return;
        this.destroyed = true;
        this.listeners.clear();
    }
    load() {
        return __awaiter(this, void 0, void 0, function* () {
            const [privacyRules, globalPrivacy] = yield Promise.all([
                this.managers.getPrivacy(privacyRulesInputKey),
                this.managers.getGlobalPrivacySettings()
            ]);
            if (this.destroyed)
                return;
            this.globalPrivacy = globalPrivacy;
            this.initialDraft = createMessagesPrivacyDraft(globalPrivacy, privacyRules, this.isPremium);
            this.draft = cloneDraft(this.initialDraft);
            this.isReady = true;
            this.emit();
        });
    }
    savePrivacyRules() {
        return __awaiter(this, void 0, void 0, function* () {
            const rules = yield createMessagesPrivacyRules(this.draft.chosenPeers, this.managers.getUserInput);
            return this.managers.setPrivacy(privacyRulesInputKey, rules);
        });
    }
    emit() {
        if (this.destroyed)
            return;
        const snapshot = this.getSnapshot();
        this.listeners.forEach((listener) => listener(snapshot));
    }
}
export { MessagesPrivacyOption };
export { getUserId };
