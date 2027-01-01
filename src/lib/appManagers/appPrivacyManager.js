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
                if(key === 'privacyKeyStatusTimestamp') this.appUsersManager.getStatuses();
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
        const normalizedRules = rules.map((inputRule) => {
            if (Array.isArray(inputRule?.users)) {
                return Object.assign({}, inputRule, {
                    users: inputRule.users.map((peerId) => this.appUsersManager.getUserInput(peerId.toUserId()))
                });
            }
            return inputRule;
        });
        return this.apiManager.invokeApi('account.setPrivacy', {
            key: {
                _: inputKey
            },
            rules: normalizedRules
        }).then((privacyRules) => {
            this.appUsersManager.saveApiUsers(privacyRules.users);
            this.appChatsManager.saveApiChats(privacyRules.chats);
            this.apiUpdatesManager.processLocalUpdate({
                _: 'updatePrivacy',
                key: {
                    _: convertInputKeyToKey(inputKey)
                },
                rules: normalizedRules.map((inputRule) => {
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
    async setContentSettings(settings) {
        await this.apiManager.invokeApi('account.setContentSettings', settings);
        await this.apiManager.getAppConfig(true);
        await this.getContentSettings(true);
    }
    async notifyAgeVerified() {
        await this.appStateManager.pushToState('ageVerification', {
            date: new Date().toISOString(),
            layer: Schema.layer,
            clientVersion: App.versionFull
        });
        await this.setContentSettings({ sensitive_enabled: true });
    }
    async getDefaultAutoDeletePeriod() {
        const result = await this.apiManager.invokeApi('messages.getDefaultHistoryTTL');
        return result.period;
    }
    async setDefaultAutoDeletePeriod(period) {
        return this.apiManager.invokeApi('messages.setDefaultHistoryTTL', { period });
    }
    async setAutoDeletePeriodFor(peerId, period) {
        const updates = await this.apiManager.invokeApi('messages.setHistoryTTL', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            period
        });
        this.apiUpdatesManager.processUpdateMessage(updates);
    }
    async getAgeVerificationCountry() {
        const appConfig = await this.apiManager.getAppConfig();
        return appConfig.verify_age_country;
    }
    async resolveAgeVerificationBot() {
        const appConfig = await this.apiManager.getAppConfig();
        const username = appConfig.verify_age_bot_username || 'TelegramAge';
        return this.appUsersManager.resolveUserByUsername(username);
    }
}
