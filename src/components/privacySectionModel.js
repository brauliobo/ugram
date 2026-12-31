import backend from '@backend';
import {PrivacyRuleInputKind, PrivacyRuleKind} from '@backend/model';
export const PrivacyType = Object.freeze({
    Everybody: 2,
    Contacts: 1,
    Nobody: 0
});
function parsePrivacyRules(rules) {
    const types = [];
    const allowPeers = { users: [], chats: [] };
    const disallowPeers = { users: [], chats: [] };
    let allowMiniApps = false;
    let disallowMiniApps = false;
    rules.forEach((rule) => {
        switch (backend.model.privacy.ruleKind(rule)) {
            case PrivacyRuleKind.ALLOW_ALL:
                types.push(PrivacyType.Everybody);
                break;
            case PrivacyRuleKind.DISALLOW_ALL:
                types.push(PrivacyType.Nobody);
                break;
            case PrivacyRuleKind.ALLOW_CONTACTS:
                types.push(PrivacyType.Contacts);
                break;
            case PrivacyRuleKind.ALLOW_CHAT_PARTICIPANTS:
                allowPeers.chats.push(...rule.chats);
                break;
            case PrivacyRuleKind.ALLOW_USERS:
                allowPeers.users.push(...rule.users);
                break;
            case PrivacyRuleKind.DISALLOW_CHAT_PARTICIPANTS:
                disallowPeers.chats.push(...rule.chats);
                break;
            case PrivacyRuleKind.DISALLOW_USERS:
                disallowPeers.users.push(...rule.users);
                break;
            case PrivacyRuleKind.ALLOW_BOTS:
                allowMiniApps = true;
                break;
            case PrivacyRuleKind.DISALLOW_BOTS:
                disallowMiniApps = true;
                break;
        }
    });
    return { type: types[0], disallowPeers, allowPeers, allowMiniApps, disallowMiniApps };
}
const DEFAULT_EXCEPTION_TEXTS = [
    'PrivacySettingsController.NeverAllow',
    'PrivacySettingsController.AlwaysAllow'
];
const PRIVACY_RADIO_OPTIONS = [{
        type: PrivacyType.Everybody,
        label: 'PrivacySettingsController.Everbody'
    }, {
        type: PrivacyType.Contacts,
        label: 'PrivacySettingsController.MyContacts'
    }, {
        type: PrivacyType.Nobody,
        label: 'PrivacySettingsController.Nobody'
    }];
export default class PrivacySectionController {
    constructor(options) {
        var _a, _b, _c;
        this.options = options;
        this.type = PrivacyType.Everybody;
        this.peerIds = {
            allow: [],
            disallow: []
        };
        this.extras = {
            allow: new Set,
            disallow: new Set
        };
        this.listeners = new Set();
        this.isReady = false;
        this.destroyed = false;
        this.captions = options.captions ? [...options.captions].reverse() : undefined;
        this.originalType = { value: (_a = options.privacyType) !== null && _a !== void 0 ? _a : PrivacyType.Everybody };
        this.isPremium = (_c = (_b = options.premium) === null || _b === void 0 ? void 0 : _b.get()) !== null && _c !== void 0 ? _c : true;
        this.radioOptions = PRIVACY_RADIO_OPTIONS
            .filter((option) => { var _a; return !((_a = options.skipTypes) === null || _a === void 0 ? void 0 : _a.includes(option.type)); })
            .map((option) => options.myContactsAndPremium && option.type === PrivacyType.Contacts ? Object.assign(Object.assign({}, option), { label: 'PrivacyMessagesContactsAndPremium' }) : option);
        if (options.premiumOnly && options.premium) {
            this.premiumCleanup = options.premium.subscribe((premium) => {
                this.setPremium(premium);
            });
        }
        this.ready = this.load();
    }
    subscribe(listener) {
        if (this.destroyed) {
            return () => { };
        }
        this.listeners.add(listener);
        listener(this.getSnapshot());
        return () => {
            this.listeners.delete(listener);
        };
    }
    getSnapshot() {
        var _a;
        const locked = this.isLocked();
        return {
            type: this.type,
            ready: this.isReady,
            locked,
            caption: locked ? this.options.premiumCaption : (_a = this.captions) === null || _a === void 0 ? void 0 : _a[this.type],
            radioOptions: this.radioOptions,
            showExceptions: !this.options.noExceptions && !locked,
            exceptions: {
                allow: this.getExceptionSnapshot('allow', this.type !== PrivacyType.Everybody && !locked),
                disallow: this.getExceptionSnapshot('disallow', this.type !== PrivacyType.Nobody && !locked)
            }
        };
    }
    isLocked() {
        return !!this.options.premiumOnly && !this.isPremium;
    }
    setType(type, force = false) {
        var _a, _b;
        if (this.destroyed || !this.radioOptions.some((option) => option.type === type)) {
            return false;
        }
        if (!force && this.isLocked() && type !== PrivacyType.Everybody) {
            return false;
        }
        this.type = type;
        (_b = (_a = this.options).onRadioChange) === null || _b === void 0 ? void 0 : _b.call(_a, type);
        this.emit();
        return true;
    }
    setExceptionSelection(key, peerIds, extras) {
        var _a, _b;
        if (this.destroyed) {
            return;
        }
        this.peerIds[key].splice(0, this.peerIds[key].length, ...peerIds);
        this.extras[key].clear();
        extras === null || extras === void 0 ? void 0 : extras.forEach((extra) => this.extras[key].add(extra));
        (_b = (_a = this.options).onRadioChange) === null || _b === void 0 ? void 0 : _b.call(_a, this.type);
        this.emit();
    }
    getExceptionSelection(key) {
        return {
            peerIds: [...this.peerIds[key]],
            extras: new Set(this.extras[key])
        };
    }
    getExceptionSummary(key) {
        const peerIds = this.peerIds[key];
        const parts = [];
        let userCount = 0;
        let chatCount = 0;
        peerIds.forEach((peerId) => {
            if (peerId.isAnyChat())
                chatCount++;
            else
                userCount++;
        });
        if (userCount)
            parts.push({ key: 'Users', args: [userCount] });
        if (chatCount)
            parts.push({ key: 'Chats', args: [chatCount] });
        if (this.options.allowMiniApps && this.extras[key].has('miniapps')) {
            parts.push({ key: 'PrivacyMiniApps' });
        }
        if (parts.length)
            return parts;
        return [{ key: 'PrivacySettingsController.AddUsers' }];
    }
    async destroy() {

            var _a;
            if (this.destroyed) {
                return this.savePromise;
            }
            this.destroyed = true;
            (_a = this.premiumCleanup) === null || _a === void 0 ? void 0 : _a.call(this);
            this.listeners.clear();
            if (!this.isReady || this.isLocked() || !this.options.inputKey) {
                return;
            }
            this.savePromise = this.save();
            return this.savePromise;

    }
    async load() {

            var _a, _b;
            const rules = this.options.inputKey ? await backend.privacy.getPrivacy(this.options.inputKey) : undefined;
            if (this.destroyed) {
                return;
            }
            const details = rules ? parsePrivacyRules(rules) : undefined;
            this.originalType.value = (_b = (_a = this.options.privacyType) !== null && _a !== void 0 ? _a : details === null || details === void 0 ? void 0 : details.type) !== null && _b !== void 0 ? _b : PrivacyType.Everybody;
            if (!this.options.noExceptions) {
                ['allow', 'disallow'].forEach((key) => {
                    const from = key === 'allow' ? details === null || details === void 0 ? void 0 : details.allowPeers : details === null || details === void 0 ? void 0 : details.disallowPeers;
                    const peerIds = this.peerIds[key];
                    peerIds.splice(0, peerIds.length);
                    peerIds.push(...((from === null || from === void 0 ? void 0 : from.users) || []).map((id) => id.toPeerId()));
                    peerIds.push(...((from === null || from === void 0 ? void 0 : from.chats) || []).map((id) => id.toPeerId(true)));
                    this.extras[key].clear();
                    if (this.options.allowMiniApps && (key === 'allow' ? details === null || details === void 0 ? void 0 : details.allowMiniApps : details === null || details === void 0 ? void 0 : details.disallowMiniApps)) {
                        this.extras[key].add('miniapps');
                    }
                });
            }
            this.setType(this.isLocked() ? PrivacyType.Everybody : this.originalType.value, true);
            this.isReady = true;
            this.emit();

    }
    setPremium(premium) {
        if (this.destroyed || this.isPremium === premium) {
            return;
        }
        this.isPremium = premium;
        this.setType(this.isLocked() ? PrivacyType.Everybody : this.originalType.value, true);
        this.emit();
    }
    getExceptionSnapshot(key, visible) {
        return {
            peerIds: [...this.peerIds[key]],
            extras: [...this.extras[key]],
            visible,
            summary: this.getExceptionSummary(key)
        };
    }
    async save() {

            const rules = [];
            switch (this.type) {
                case PrivacyType.Everybody:
                    rules.push(backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_ALL));
                    break;
                case PrivacyType.Contacts:
                    rules.push(backend.model.input.privacyRule(PrivacyRuleInputKind.ALLOW_CONTACTS));
                    break;
                case PrivacyType.Nobody:
                    rules.push(backend.model.input.privacyRule(PrivacyRuleInputKind.DISALLOW_ALL));
                    break;
            }
            if (!this.options.noExceptions) {
                const exceptionRules = [
                    ['allow', PrivacyRuleInputKind.ALLOW_CHAT_PARTICIPANTS, PrivacyRuleInputKind.ALLOW_USERS, PrivacyRuleInputKind.ALLOW_BOTS],
                    ['disallow', PrivacyRuleInputKind.DISALLOW_CHAT_PARTICIPANTS, PrivacyRuleInputKind.DISALLOW_USERS, PrivacyRuleInputKind.DISALLOW_BOTS]
                ];
                for (const [key, chatRuleKind, userRuleKind, botsRuleKind] of exceptionRules) {
                    const visible = key === 'allow' ? this.type !== PrivacyType.Everybody : this.type !== PrivacyType.Nobody;
                    if (!visible)
                        continue;
                    const peers = this.splitPeersByType(this.peerIds[key]);
                    if (peers.chats.length) {
                        rules.push(backend.model.input.privacyRule({ kind: chatRuleKind, chats: peers.chats }));
                    }
                    if (peers.users.length) {
                        rules.push(backend.model.input.privacyRule({
                            kind: userRuleKind,
                            users: await Promise.all(peers.users.map((userId) => backend.users.resolveUserRef(userId)))
                        }));
                    }
                    if (this.options.allowMiniApps && this.extras[key].has('miniapps')) {
                        rules.push(backend.model.input.privacyRule(botsRuleKind));
                    }
                }
            }
            await backend.privacy.setPrivacy(this.options.inputKey, rules);

    }
    splitPeersByType(peerIds) {
        const peers = { users: [], chats: [] };
        peerIds.forEach((peerId) => {
            if (peerId.isAnyChat())
                peers.chats.push(peerId.toChatId());
            else
                peers.users.push(peerId);
        });
        return peers;
    }
    emit() {
        if (this.destroyed) {
            return;
        }
        const snapshot = this.getSnapshot();
        this.listeners.forEach((listener) => listener(snapshot));
    }
}
