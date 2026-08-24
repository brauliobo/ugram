var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import App from '@config/app';
import ctx from '@environment/ctx';
import { bigIntFromBytes } from '@helpers/bigInt/bigIntConversion';
import tsNow from '@helpers/tsNow';
import AccountController from '@lib/accounts/accountController';
import { AppManager } from '@appManagers/manager';
import { DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD, normalizeAuthorizationAutoconfirmPeriod } from '@appManagers/utils/authorizationAutoconfirmPeriod';
export { DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD } from '@appManagers/utils/authorizationAutoconfirmPeriod';
const isSameAuthorization = (a, b) => {
    return '' + a.hash === '' + b.hash &&
        a.date === b.date &&
        a.device === b.device &&
        a.location === b.location;
};
const areSameAuthorizations = (a, b) => {
    return a.length === b.length && a.every((authorization, index) => {
        return isSameAuthorization(authorization, b[index]);
    });
};
export function applyUnconfirmedAuthorizationUpdate(authorizations, update) {
    var _a, _b, _c;
    const updated = authorizations.filter((authorization) => {
        return '' + authorization.hash !== '' + update.hash;
    });
    if (update.pFlags.unconfirmed) {
        updated.unshift({
            hash: update.hash,
            date: (_a = update.date) !== null && _a !== void 0 ? _a : 0,
            device: (_b = update.device) !== null && _b !== void 0 ? _b : '',
            location: (_c = update.location) !== null && _c !== void 0 ? _c : ''
        });
    }
    return updated;
}
export function filterExpiredUnconfirmedAuthorizations(authorizations, period, now = tsNow(true)) {
    return authorizations.filter((authorization) => {
        return authorization.date + period > now;
    });
}
export default class AppAccountManager extends AppManager {
    constructor() {
        super(...arguments);
        this.unconfirmedAuthorizations = [];
        this.unconfirmedAuthorizationMutationVersion = 0;
        this.unconfirmedAuthorizationClearVersion = 0;
        this.unconfirmedAuthorizationMutations = new Map();
        this.authorizationAutoconfirmPeriod = DEFAULT_AUTHORIZATION_AUTOCONFIRM_PERIOD;
        this.authorizationAutoconfirmPeriodVersion = 0;
    }
    after() {
        const pendingUpdates = [];
        let loaded = false;
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateNewAuthorization: (update) => {
                if (!loaded) {
                    pendingUpdates.push(update);
                    return;
                }
                this.processNewAuthorizationUpdate(update);
            }
        });
        this.rootScope.addEventListener('app_config', (appConfig) => {
            ++this.authorizationAutoconfirmPeriodVersion;
            this.setAuthorizationAutoconfirmPeriod(appConfig.authorization_autoconfirm_period, loaded);
        });
        this.rootScope.addEventListener('user_auth', () => {
            this.unconfirmedAuthorizationsLoaded.then(() => {
                this.getAuthorizations().catch(() => { });
            });
        });
        const periodVersion = this.authorizationAutoconfirmPeriodVersion;
        const loadedPromise = this.appStateManager.getState().then((state) => {
            var _a, _b;
            if (periodVersion === this.authorizationAutoconfirmPeriodVersion) {
                this.setAuthorizationAutoconfirmPeriod((_a = state.appConfig) === null || _a === void 0 ? void 0 : _a.authorization_autoconfirm_period, false);
            }
            const saved = (_b = state.unconfirmedAuthorizations) !== null && _b !== void 0 ? _b : [];
            const restored = filterExpiredUnconfirmedAuthorizations(saved, this.authorizationAutoconfirmPeriod);
            this.unconfirmedAuthorizations = restored;
            if (!areSameAuthorizations(saved, restored)) {
                this.appStateManager.pushToState('unconfirmedAuthorizations', restored);
            }
            loaded = true;
            pendingUpdates.forEach((update) => this.processNewAuthorizationUpdate(update));
            this.scheduleAuthorizationExpiration();
        });
        this.unconfirmedAuthorizationsLoaded = loadedPromise;
        return loadedPromise;
    }
    setAuthorizationAutoconfirmPeriod(period, updateAuthorizations = true) {
        const normalizedPeriod = normalizeAuthorizationAutoconfirmPeriod(period);
        if (this.authorizationAutoconfirmPeriod === normalizedPeriod)
            return;
        this.authorizationAutoconfirmPeriod = normalizedPeriod;
        if (updateAuthorizations) {
            this.setUnconfirmedAuthorizations(this.unconfirmedAuthorizations);
        }
    }
    scheduleAuthorizationExpiration() {
        if (this.authorizationExpirationTimeout !== undefined) {
            ctx.clearTimeout(this.authorizationExpirationTimeout);
            this.authorizationExpirationTimeout = undefined;
        }
        if (!this.unconfirmedAuthorizations.length)
            return;
        const expiresAt = Math.min(...this.unconfirmedAuthorizations.map((authorization) => {
            return authorization.date + this.authorizationAutoconfirmPeriod;
        }));
        const delay = Math.max(0, expiresAt - tsNow(true)) * 1000;
        this.authorizationExpirationTimeout = ctx.setTimeout(() => {
            this.authorizationExpirationTimeout = undefined;
            this.setUnconfirmedAuthorizations(this.unconfirmedAuthorizations);
        }, delay);
    }
    setUnconfirmedAuthorizations(authorizations) {
        const updated = filterExpiredUnconfirmedAuthorizations(authorizations, this.authorizationAutoconfirmPeriod);
        if (areSameAuthorizations(this.unconfirmedAuthorizations, updated)) {
            this.scheduleAuthorizationExpiration();
            return;
        }
        this.unconfirmedAuthorizations = updated;
        this.appStateManager.pushToState('unconfirmedAuthorizations', updated);
        this.rootScope.dispatchEvent('unconfirmed_authorizations_update', updated);
        this.scheduleAuthorizationExpiration();
    }
    processNewAuthorizationUpdate(update) {
        const updated = applyUnconfirmedAuthorizationUpdate(this.unconfirmedAuthorizations, update);
        this.recordUnconfirmedAuthorizationMutation(update.hash, updated.find((authorization) => '' + authorization.hash === '' + update.hash));
        this.setUnconfirmedAuthorizations(updated);
    }
    removeUnconfirmedAuthorization(hash) {
        this.recordUnconfirmedAuthorizationMutation(hash);
        this.setUnconfirmedAuthorizations(this.unconfirmedAuthorizations.filter((authorization) => {
            return '' + authorization.hash !== '' + hash;
        }));
    }
    recordUnconfirmedAuthorizationMutation(hash, authorization) {
        this.unconfirmedAuthorizationMutations.set('' + hash, {
            version: ++this.unconfirmedAuthorizationMutationVersion,
            authorization
        });
    }
    applyUnconfirmedAuthorizationMutations(authorizations, afterVersion) {
        if (this.unconfirmedAuthorizationClearVersion > afterVersion) {
            authorizations = [];
            afterVersion = this.unconfirmedAuthorizationClearVersion;
        }
        const mutations = Array.from(this.unconfirmedAuthorizationMutations.entries())
            .filter(([, mutation]) => mutation.version > afterVersion)
            .sort((a, b) => a[1].version - b[1].version);
        return mutations.reduce((updated, [hash, mutation]) => {
            updated = updated.filter((authorization) => '' + authorization.hash !== hash);
            if (mutation.authorization) {
                updated.unshift(mutation.authorization);
            }
            return updated;
        }, authorizations);
    }
    getUnconfirmedAuthorizationsFromSessions(authorizations) {
        return authorizations
            .filter((authorization) => authorization.pFlags.unconfirmed)
            .map((authorization) => ({
            hash: authorization.hash,
            date: authorization.date_created,
            device: [authorization.device_model, authorization.platform].filter(Boolean).join(', ') ||
                [authorization.app_name, authorization.app_version].filter(Boolean).join(' '),
            location: [authorization.region, authorization.country].filter(Boolean).join(', ')
        }))
            .sort((a, b) => b.date - a.date);
    }
    getUnconfirmedAuthorizations() {
        return this.unconfirmedAuthorizations.slice();
    }
    initPasskeyRegistration() {
        return this.apiManager.invokeApi('account.initPasskeyRegistration');
    }
    registerPasskey(credential) {
        return this.apiManager.invokeApi('account.registerPasskey', { credential });
    }
    getPasskeys() {
        return this.apiManager.invokeApi('account.getPasskeys');
    }
    deletePasskey(id) {
        return this.apiManager.invokeApiSingle('account.deletePasskey', { id });
    }
    initPasskeyLogin() {
        return this.apiManager.invokeApi('auth.initPasskeyLogin', {
            api_hash: App.hash,
            api_id: App.id
        });
    }
    getPasskeyLoginOptions() {
        return Promise.all([
            this.apiManager.getBaseDcId(),
            this.initPasskeyLogin()
        ]);
    }
    setPasskeyLoginBaseDcId(dcId) {
        return this.apiManager.setBaseDcId(dcId);
    }
    finishPasskeyLogin(credential, fromDcId) {
        return __awaiter(this, void 0, void 0, function* () {
            const fromAuthKey = fromDcId ? yield this.apiManager.getAuthKeyFromHex((yield AccountController.get(this.getAccountNumber()))[`dc${fromDcId}_auth_key`]) : undefined;
            return this.apiManager.invokeApi('auth.finishPasskeyLogin', Object.assign({ credential }, (fromDcId ? {
                from_dc_id: fromDcId,
                from_auth_key_id: bigIntFromBytes(fromAuthKey.id.reverse()).toString()
            } : {})), { ignoreErrors: true }).then((authorization) => {
                if (authorization._ === 'auth.authorization') {
                    this.apiManager.setUser(authorization.user);
                }
                return authorization;
            });
        });
    }
    sendSignInCode(phoneNumber) {
        return this.apiManager.invokeApi('auth.sendCode', {
            phone_number: phoneNumber,
            api_id: App.id,
            api_hash: App.hash,
            settings: {
                _: 'codeSettings',
                pFlags: {}
            }
        }).then((code) => __awaiter(this, void 0, void 0, function* () {
            if (code._ === 'auth.sentCodeSuccess' && code.authorization._ === 'auth.authorization') {
                yield this.apiManager.setUser(code.authorization.user);
            }
            return code;
        }));
    }
    signIn(params) {
        return __awaiter(this, void 0, void 0, function* () {
            const authorization = yield this.apiManager.invokeApi('auth.signIn', params, { ignoreErrors: true });
            if (authorization._ === 'auth.authorization') {
                yield this.apiManager.setUser(authorization.user);
            }
            return authorization;
        });
    }
    signUp(params) {
        return __awaiter(this, void 0, void 0, function* () {
            const authorization = yield this.apiManager.invokeApi('auth.signUp', params);
            if (authorization._ === 'auth.authorization') {
                yield this.apiManager.setUser(authorization.user);
            }
            return authorization;
        });
    }
    processLoginToken(loginToken) {
        return __awaiter(this, void 0, void 0, function* () {
            if (loginToken._ === 'auth.loginTokenSuccess' && loginToken.authorization._ === 'auth.authorization') {
                yield this.apiManager.setUser(loginToken.authorization.user);
            }
            return loginToken;
        });
    }
    resetLoginEmail(phoneNumber, phoneCodeHash) {
        return this.apiManager.invokeApi('auth.resetLoginEmail', {
            phone_number: phoneNumber,
            phone_code_hash: phoneCodeHash
        });
    }
    exportLoginToken(exceptIds) {
        return __awaiter(this, void 0, void 0, function* () {
            const loginToken = yield this.apiManager.invokeApi('auth.exportLoginToken', {
                api_id: App.id,
                api_hash: App.hash,
                except_ids: exceptIds
            }, { ignoreErrors: true });
            return this.processLoginToken(loginToken);
        });
    }
    importLoginToken(token, dcId) {
        return __awaiter(this, void 0, void 0, function* () {
            if (dcId !== undefined) {
                yield this.apiManager.setBaseDcId(dcId);
            }
            const loginToken = yield this.apiManager.invokeApi('auth.importLoginToken', { token }, Object.assign(Object.assign({}, (dcId !== undefined ? { dcId } : {})), { ignoreErrors: true }));
            return this.processLoginToken(loginToken);
        });
    }
    importWebTokenAuthorization(data) {
        return __awaiter(this, void 0, void 0, function* () {
            yield this.apiManager.setBaseDcId(data.dcId);
            const authorization = yield this.apiManager.invokeApi('auth.importWebTokenAuthorization', {
                api_id: App.id,
                api_hash: App.hash,
                web_auth_token: data.token
            }, { dcId: data.dcId, ignoreErrors: true });
            if (authorization._ === 'auth.authorization') {
                yield this.apiManager.setUser(authorization.user);
            }
            return authorization;
        });
    }
    prepareSignIn() {
        return this.apiManager.invokeApi('help.getNearestDc').then((nearestDcResult) => {
            const dcs = new Set([1, 2, 3, 4, 5]);
            dcs.delete(nearestDcResult.this_dc);
            if (nearestDcResult.nearest_dc !== nearestDcResult.this_dc) {
                dcs.delete(nearestDcResult.nearest_dc);
                this.apiManager.getNetworkerVoid(nearestDcResult.nearest_dc);
            }
            const warmNextDc = () => __awaiter(this, void 0, void 0, function* () {
                const dcId = dcs.values().next().value;
                if (!dcId)
                    return;
                dcs.delete(dcId);
                const accountData = yield AccountController.get(this.getAccountNumber());
                const key = accountData[`dc${dcId}_auth_key`];
                if (key)
                    return warmNextDc();
                setTimeout(() => {
                    this.apiManager.getNetworkerVoid(dcId).finally(warmNextDc);
                }, 3000);
            });
            void warmNextDc();
            return nearestDcResult;
        });
    }
    getSuggestedLanguageCode() {
        return Promise.resolve(this.apiManager.getConfig()).then((config) => config.suggested_lang_code);
    }
    sendVerifyEmailCode(purpose, email) {
        return this.apiManager.invokeApi('account.sendVerifyEmailCode', { purpose, email });
    }
    verifyEmail(purpose, verification) {
        return this.apiManager.invokeApi('account.verifyEmail', { purpose, verification });
    }
    getAuthorizations() {
        if (this.authorizationsPromise)
            return this.authorizationsPromise;
        const mutationVersion = this.unconfirmedAuthorizationMutationVersion;
        const promise = this.authorizationsPromise = this.apiManager.invokeApi('account.getAuthorizations')
            .then((authorizations) => {
            this.setUnconfirmedAuthorizations(this.applyUnconfirmedAuthorizationMutations(this.getUnconfirmedAuthorizationsFromSessions(authorizations.authorizations), mutationVersion));
            return authorizations;
        })
            .finally(() => {
            if (this.authorizationsPromise === promise) {
                this.authorizationsPromise = undefined;
            }
        });
        return promise;
    }
    resetAuthorization(hash) {
        return this.apiManager.invokeApi('account.resetAuthorization', { hash }).then((result) => {
            if (result) {
                this.removeUnconfirmedAuthorization(hash);
            }
            return result;
        });
    }
    resetAuthorizations() {
        return this.apiManager.invokeApi('auth.resetAuthorizations').then((result) => {
            if (result) {
                this.unconfirmedAuthorizationClearVersion = ++this.unconfirmedAuthorizationMutationVersion;
                this.unconfirmedAuthorizationMutations.clear();
                this.setUnconfirmedAuthorizations([]);
            }
            return result;
        });
    }
    // Wraps account.changeAuthorizationSettings. Used by the Speakers-and-Camera
    // settings tab to flip the "Accept calls on this device" switch — which the
    // server stores as the inverted `call_requests_disabled` flag on the
    // session's Authorization. `hash` is the session id from getAuthorizations().
    changeAuthorizationSettings(hash, options) {
        return this.apiManager.invokeApi('account.changeAuthorizationSettings', {
            hash,
            call_requests_disabled: options.callRequestsDisabled,
            encrypted_requests_disabled: options.encryptedRequestsDisabled,
            confirmed: options.confirmed
        }).then((result) => {
            if (result && options.confirmed) {
                this.removeUnconfirmedAuthorization(hash);
            }
            return result;
        });
    }
    confirmUnconfirmedAuthorization(hash) {
        return this.changeAuthorizationSettings(hash, { confirmed: true });
    }
    deleteAccount(reason) {
        return this.apiManager.invokeApi('account.deleteAccount', { reason });
    }
}
