var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import getPrivacyRulesDetails from '@appManagers/utils/privacy/getPrivacyRulesDetails';
import PrivacyType from '@appManagers/utils/privacy/privacyType';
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
    destroy() {
        return __awaiter(this, void 0, void 0, function* () {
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
        });
    }
    load() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            const rules = this.options.inputKey ? yield this.options.managers.getPrivacy(this.options.inputKey) : undefined;
            if (this.destroyed) {
                return;
            }
            const details = rules ? getPrivacyRulesDetails(rules) : undefined;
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
        });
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
    save() {
        return __awaiter(this, void 0, void 0, function* () {
            const rules = [];
            switch (this.type) {
                case PrivacyType.Everybody:
                    rules.push({ _: 'inputPrivacyValueAllowAll' });
                    break;
                case PrivacyType.Contacts:
                    rules.push({ _: 'inputPrivacyValueAllowContacts' });
                    break;
                case PrivacyType.Nobody:
                    rules.push({ _: 'inputPrivacyValueDisallowAll' });
                    break;
            }
            if (!this.options.noExceptions) {
                const exceptionRules = [
                    ['allow', 'inputPrivacyValueAllowChatParticipants', 'inputPrivacyValueAllowUsers', 'inputPrivacyValueAllowBots'],
                    ['disallow', 'inputPrivacyValueDisallowChatParticipants', 'inputPrivacyValueDisallowUsers', 'inputPrivacyValueDisallowBots']
                ];
                for (const [key, chatRule, userRule, botsRule] of exceptionRules) {
                    const visible = key === 'allow' ? this.type !== PrivacyType.Everybody : this.type !== PrivacyType.Nobody;
                    if (!visible)
                        continue;
                    const peers = this.splitPeersByType(this.peerIds[key]);
                    if (peers.chats.length) {
                        rules.push({ _: chatRule, chats: peers.chats });
                    }
                    if (peers.users.length) {
                        rules.push({
                            _: userRule,
                            users: yield Promise.all(peers.users.map((userId) => this.options.managers.getUserInput(userId)))
                        });
                    }
                    if (this.options.allowMiniApps && this.extras[key].has('miniapps')) {
                        rules.push({ _: botsRule });
                    }
                }
            }
            yield this.options.managers.setPrivacy(this.options.inputKey, rules);
        });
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
