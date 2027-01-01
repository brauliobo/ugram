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
    async updateSettings({currentPassword, newPassword, hint = '', email} = {}) {
        let state = await this.getState();
        const settings = {_: 'account.passwordInputSettings', hint, email};
        if(currentPassword && newPassword && state.pFlags.has_secure_values) {
            const proof = await this.getInputCheckPassword({password: currentPassword, state});
            const {secure_settings} = await this.getPasswordSettings(proof);
            if(!secure_settings) throw new Error('PASSPORT_SECRET_INVALID');
            state = await this.getState();
            settings.new_secure_settings = await this.cryptoWorker.invokeCrypto(
                'passport-rewrap', currentPassword, secure_settings, newPassword, state.new_secure_algo
            );
        }
        const salt = state.new_algo.salt1;
        const salt1 = randomize(new Uint8Array(salt.length + 32));
        salt1.set(salt);
        settings.new_algo = state.new_algo = {...state.new_algo, salt1};
        const [password, hash] = await Promise.all([
            currentPassword ? this.getInputCheckPassword({password: currentPassword, state}) : {_: 'inputCheckPasswordEmpty'},
            newPassword ? this.cryptoWorker.invokeCrypto('computeSRP', newPassword, state, true) : new Uint8Array()
        ]);
        settings.new_password_hash = hash;
        return this.apiManager.invokeApi('account.updatePasswordSettings', {password, new_settings: settings});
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
