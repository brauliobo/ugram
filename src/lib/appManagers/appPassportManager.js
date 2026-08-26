import {AppManager} from '@appManagers/manager';

// Transport boundary for Telegram Passport. Encryption, file upload and form
// validation stay in a dedicated UI/crypto layer; callers never invoke MTProto.
export default class AppPassportManager extends AppManager {
    getPassportConfig(hash = this.passportConfig?.hash || 0) {
        return this.apiManager.invokeApiSingle('help.getPassportConfig', {hash}).then((result) => {
            if (result?._ === 'help.passportConfig') {
                this.passportConfig = result;
                return result;
            }
            if (result?._ === 'help.passportConfigNotModified' && this.passportConfig) {
                return this.passportConfig;
            }
            return result;
        });
    }
    getAuthorizationForm(botId, scope, publicKey) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'account.getAuthorizationForm',
            params: {
                bot_id: botId,
                scope,
                public_key: publicKey
            },
            processResult: (form) => {
                this.appUsersManager.saveApiUsers(form.users);
                return form;
            }
        });
    }
    // Sends already encrypted Passport credentials; encryption stays outside the manager.
    acceptAuthorization({botId, scope, publicKey, valueHashes, credentials}) {
        return this.apiManager.invokeApi('account.acceptAuthorization', {
            bot_id: botId,
            scope,
            public_key: publicKey,
            value_hashes: valueHashes,
            credentials
        });
    }
    getAllSecureValues() {
        return this.apiManager.invokeApiSingle('account.getAllSecureValues');
    }
    getSecureValue(types = []) {
        return this.apiManager.invokeApiSingle('account.getSecureValue', {types});
    }
    saveSecureValue(value, secureSecretId) {
        return this.apiManager.invokeApiSingle('account.saveSecureValue', {
            value,
            secure_secret_id: secureSecretId
        });
    }
    deleteSecureValue(types = []) {
        return this.apiManager.invokeApiSingle('account.deleteSecureValue', {types});
    }
    setSecureValueErrors(userId, errors) {
        return this.apiManager.invokeApiSingle('users.setSecureValueErrors', {
            id: this.appUsersManager.getUserInput(userId),
            errors
        });
    }
}
