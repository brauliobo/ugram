/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import randomize from '@helpers/array/randomize';
import { AppManager } from '@appManagers/manager';
export class PasswordManager extends AppManager {
    getState() {
        return this.apiManager.invokeApi('account.getPassword');
    }
    getPasswordSettings(password) {
        return this.apiManager.invokeApi('account.getPasswordSettings', {password});
    }
    updateSettings(settings = {}) {
        // state = Object.assign({}, state);
        // state.new_algo = Object.assign({}, state.new_algo);
        return this.getState().then((state) => {
            let currentHashPromise;
            let newHashPromise;
            const params = {
                password: null,
                new_settings: {
                    _: 'account.passwordInputSettings',
                    hint: settings.hint,
                    email: settings.email
                }
            };
            if (settings.currentPassword) {
                currentHashPromise = this.cryptoWorker.invokeCrypto('computeSRP', settings.currentPassword, state, false);
            }
            else {
                currentHashPromise = Promise.resolve({
                    _: 'inputCheckPasswordEmpty'
                });
            }
            // * https://core.telegram.org/api/srp#setting-a-new-2fa-password, but still there is a mistake, TDesktop passes 'new_algo' everytime
            const newAlgo = state.new_algo;
            const salt1 = new Uint8Array(newAlgo.salt1.length + 32);
            randomize(salt1);
            salt1.set(newAlgo.salt1, 0);
            newAlgo.salt1 = salt1;
            if (settings.newPassword) {
                newHashPromise = this.cryptoWorker.invokeCrypto('computeSRP', settings.newPassword, state, true);
            }
            else {
                newHashPromise = Promise.resolve(new Uint8Array());
            }
            return Promise.all([currentHashPromise, newHashPromise]).then((hashes) => {
                var _a;
                var _b;
                params.password = hashes[0];
                params.new_settings.new_algo = newAlgo;
                params.new_settings.new_password_hash = hashes[1];
                (_a = (_b = params.new_settings).hint) !== null && _a !== void 0 ? _a : (_b.hint = '');
                return this.apiManager.invokeApi('account.updatePasswordSettings', params);
            });
        });
    }
    getInputCheckPassword({password, state}) {
        return this.cryptoWorker.invokeCrypto('computeSRP', password, state, false);
    }
    check(password, state, options = {}) {
        return this.getInputCheckPassword({password, state}).then((inputCheckPassword) => {
            return this.apiManager.invokeApi('auth.checkPassword', {
                password: inputCheckPassword
            }, options).then((auth) => {
                if (auth._ === 'auth.authorization') {
                    this.apiManager.setUser(auth.user);
                }
                return auth;
            });
        });
    }
    confirmPasswordEmail(code) {
        return this.apiManager.invokeApi('account.confirmPasswordEmail', { code });
    }
    requestRecovery(options = {}) {
        return this.apiManager.invokeApi('auth.requestPasswordRecovery', {}, options);
    }
    async confirmPasswordResetEmail(code) {
        const res = await this.apiManager.invokeApi('auth.recoverPassword', { code });
        if (res._ === 'auth.authorization') {
            this.apiManager.setUser(res.user);
        }
        return res;
    }
    resendPasswordEmail() {
        return this.apiManager.invokeApi('account.resendPasswordEmail');
    }
    cancelPasswordEmail() {
        return this.apiManager.invokeApi('account.cancelPasswordEmail');
    }
    resetPassword() {
        return this.apiManager.invokeApi('account.resetPassword');
    }
    declinePasswordReset() {
        return this.apiManager.invokeApi('account.declinePasswordReset');
    }
    async getTmpPassword(credentials, period) {
        const srp = await this.getInputCheckPassword(credentials);
        return this.apiManager.invokeApi('account.getTmpPassword', { password: srp, period });
    }
}
