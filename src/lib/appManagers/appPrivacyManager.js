var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import convertInputKeyToKey from '@helpers/string/convertInputKeyToKey';
import { AppManager } from '@appManagers/manager';
import App from '@config/app';
import Schema from '@lib/mtproto/schema';
export class AppPrivacyManager extends AppManager {
    constructor() {
        super(...arguments);
        this.privacy = {};
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updatePrivacy: (update) => {
                const key = update.key._;
                this.privacy[key] = update.rules;
                this.rootScope.dispatchEvent('privacy_update', update);
            }
        });
        // * preload content settings and global privacy so the chat-open
        // * gift-button visibility check can resolve synchronously via the
        // * acknowledged pattern (avoids a render flicker).
        this.rootScope.addEventListener('user_auth', () => {
            this.getContentSettings();
            this.getGlobalPrivacySettings();
        });
    }
    setPrivacy(inputKey, rules) {
        return this.apiManager.invokeApi('account.setPrivacy', {
            key: {
                _: inputKey
            },
            rules
        }).then((privacyRules) => {
            this.appUsersManager.saveApiUsers(privacyRules.users);
            this.appChatsManager.saveApiChats(privacyRules.chats);
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updatePrivacy',
                key: {
                    _: convertInputKeyToKey(inputKey)
                },
                rules: rules.map((inputRule) => {
                    const rule = {};
                    Object.assign(rule, inputRule);
                    rule._ = convertInputKeyToKey(rule._);
                    return rule;
                })
            });
            // console.log('privacy rules', inputKey, privacyRules, privacyRules.rules);
            return privacyRules.rules;
        });
    }
    getPrivacy(inputKey) {
        const privacyKey = convertInputKeyToKey(inputKey);
        const rules = this.privacy[privacyKey];
        if (rules) {
            return Promise.resolve(rules);
        }
        return this.privacy[privacyKey] = this.apiManager.invokeApi('account.getPrivacy', {
            key: {
                _: inputKey
            }
        }).then((privacyRules) => {
            this.appUsersManager.saveApiUsers(privacyRules.users);
            this.appChatsManager.saveApiChats(privacyRules.chats);
            // console.log('privacy rules', inputKey, privacyRules, privacyRules.rules);
            return this.privacy[privacyKey] = privacyRules.rules;
        });
    }
    getGlobalPrivacySettings() {
        // Return the resolved value SYNCHRONOUSLY when cached, so that
        // managers.acknowledged.appPrivacyManager.getGlobalPrivacySettings()
        // reports cached:true and `result` is a value (not a Promise). The
        // chat-input gift-button visibility check relies on this to apply
        // during the render closure without flicker.
        if (this.globalPrivacy && !(this.globalPrivacy instanceof Promise)) {
            return this.globalPrivacy;
        }
        if (this.globalPrivacy)
            return this.globalPrivacy;
        return this.globalPrivacy = this.apiManager.invokeApi('account.getGlobalPrivacySettings').then((settings) => {
            return this.globalPrivacy = settings;
        });
    }
    setGlobalPrivacySettings(settings) {
        return this.apiManager.invokeApi('account.setGlobalPrivacySettings', { settings }).then((updated) => {
            this.globalPrivacy = updated;
            this.rootScope.dispatchEvent('global_privacy_update', updated);
            return updated;
        });
    }
    getContentSettings(overwrite) {
        return this.appStateManager.getSomethingCached({
            key: 'accountContentSettings',
            defaultValue: {
                _: 'account.contentSettings',
                pFlags: {}
            },
            getValue: () => this.apiManager.invokeApi('account.getContentSettings'),
            overwrite
        });
    }
    setContentSettings(settings) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.apiManager.invokeApi('account.setContentSettings', settings);
            yield this.apiManager.getAppConfig(true);
            yield this.getContentSettings(true);
        });
    }
    notifyAgeVerified() {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.appStateManager.pushToState('ageVerification', {
                date: new Date().toISOString(),
                layer: Schema.layer,
                clientVersion: App.versionFull
            });
            yield this.setContentSettings({ sensitive_enabled: true });
        });
    }
    getDefaultAutoDeletePeriod() {
        return __awaiter(this, void 0, void 0, function* () {
            const result = yield this.apiManager.invokeApi('messages.getDefaultHistoryTTL');
            return result.period;
        });
    }
    setDefaultAutoDeletePeriod(period) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.apiManager.invokeApi('messages.setDefaultHistoryTTL', { period });
        });
    }
    setAutoDeletePeriodFor(peerId, period) {
        return __awaiter(this, void 0, void 0, function* () {
            const updates = yield this.apiManager.invokeApi('messages.setHistoryTTL', {
                peer: this.appPeersManager.getInputPeerById(peerId),
                period
            });
            this.apiUpdatesManager.processUpdateMessage(updates);
        });
    }
}
