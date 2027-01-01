import ctx from '@environment/ctx';
import callbackify from '@helpers/callbackify';
import readAppConfigLimit from '@appManagers/utils/limits/readAppConfigLimit';
import readAvailability from '@appManagers/utils/limits/readAvailability';
import readFreeze from '@appManagers/utils/limits/readFreeze';
import readLimits from '@appManagers/utils/limits/readLimits';
import { ignoreRestrictionReasons } from '@helpers/restrictions';
import {AppManager} from '@appManagers/manager';
import rootScope from '@lib/rootScope';
import makeError from '@helpers/makeError';
export default class ApiManagerMethods extends AppManager {
    constructor() {
        super();
        this.resetRequestSession();
        this.afterMessageIdTemp = 0;
    }
    resetRequestSession() {
        this.requestSession = {loggingOut: false};
        this.cachedExportPromise = {};
        this.afterMessageTempIds = {};
        this.hashes = {};
        this.apiPromisesSingleProcess = {};
        this.apiPromisesSingle = {};
        this.apiPromisesCacheable = {};
    }
    after() {
        this.rootScope.addEventListener('managers_ready', async() => {
            const {appConfig, config} = await promise;
            if(appConfig) {
                this.applyAppConfig(appConfig, false);
            }
            if(config && config._ === 'config' && !this.config) {
                this.config = config;
                this.rootScope.dispatchEvent('config', config);
            }
        }, {once: true});
        const promise = this.appStateManager.getState().then((state) => {
            if(state?.config && state.config._ === 'config' && !this.config) {
                this.config = state.config;
            }
            if(state?.appConfig && !this.appConfig) {
                this.appConfig = state.appConfig;
            }
            return {
                appConfig: state?.appConfig,
                config: state?.config
            };
        });
        return promise;
    }
    setUser(user) {
        this.appUsersManager.saveApiUser(user);
        rootScope.dispatchEvent('account_logged_in', {
            accountNumber: this.getAccountNumber(),
            userId: user.id
        });
        return this.setUserAuth(user.id);
    }
    invokeApiAfter(method, params = {}, options = {}) {
        let o = options;
        o.prepareTempMessageId = '' + ++this.afterMessageIdTemp;
        o = Object.assign({}, options);
        options.messageId = o.prepareTempMessageId;
        // console.log('will invokeApi:', method, params, options);
        return this.invokeApi(method, params, o);
    }
    invokeApiHashable(o) {
        var _a, _b;
        // @ts-ignore
        (_a = o.params) !== null && _a !== void 0 ? _a : (o.params = {});
        (_b = o.options) !== null && _b !== void 0 ? _b : (o.options = {});
        // console.log('will invokeApi:', method, params, options);
        const { params, options, method, overwrite } = o;
        const queryJSON = JSON.stringify(params);
        let cached;
        if (this.hashes[method]) {
            cached = this.hashes[method][queryJSON];
            if (cached) {
                if (overwrite) {
                    delete this.hashes[method][queryJSON];
                    cached = undefined;
                }
                else {
                    params.hash = cached.hash;
                }
            }
        }
        return this.invokeApiSingleProcess({
            method,
            processResult: (result) => {
                if (result._.includes('NotModified')) {
                    // this.debug && this.log.warn('NotModified saved!', method, queryJSON);
                    return cached.result;
                }
                if (result.hash /*  || result.messages */) {
                    const hash = result.hash /*  || this.computeHash(result.messages) */;
                    if (!this.hashes[method])
                        this.hashes[method] = {};
                    cached = this.hashes[method][queryJSON] = {
                        hash,
                        result
                    };
                }
                if (o.processResult) {
                    const newResult = o.processResult(result);
                    return cached ? cached.result = newResult : newResult;
                }
                return result;
            },
            params,
            options
        });
    }
    invokeApiSingle(method, params = {}, options = {}) {
        if(options.failIfOffline && this.isOffline?.()) {
            const err = makeError('OFFLINE');
            err.handled = true;
            return Promise.reject(err);
        }
        const q = method + '-' + JSON.stringify(params);
        const cache = this.apiPromisesSingle;
        if(cache[q]) {
            return cache[q];
        }
        return cache[q] = this.invokeApi(method, params, options).finally(() => {
            delete cache[q];
        });
    }
    invokeApiSingleProcess(o) {
        var _a, _b, _c;
        (_a = o.params) !== null && _a !== void 0 ? _a : (o.params = {});
        (_b = o.options) !== null && _b !== void 0 ? _b : (o.options = {});
        const {method, processResult, processError, params, options} = o;
        if(options.failIfOffline && this.isOffline?.()) {
            const err = makeError('OFFLINE');
            err.handled = true;
            if(processError) {
                try {
                    return Promise.resolve(processError(err));
                } catch(e) {
                    return Promise.reject(e);
                }
            }
            return Promise.reject(err);
        }
        const cache = this.apiPromisesSingleProcess;
        const cacheKey = options.cacheKey || JSON.stringify(params);
        const map = (_c = cache[method]) !== null && _c !== void 0 ? _c : (cache[method] = new Map());
        const oldPromise = map.get(cacheKey);
        if (oldPromise && !options.overwrite) {
            return oldPromise;
        }
        const getNewPromise = () => {
            const promise = map.get(cacheKey);
            return promise === p ? undefined : promise;
        };
        const originalPromise = this.invokeApi(method, params, options);
        const newPromise = originalPromise.then((result) => {
            return getNewPromise() || (processResult ? processResult(result) : result);
        }, (error) => {
            const promise = getNewPromise();
            if (promise) {
                return promise;
            }
            if (!processError) {
                throw error;
            }
            return processError(error);
        });
        const p = newPromise.finally(() => {
            if (map.get(cacheKey) !== p) {
                return;
            }
            map.delete(cacheKey);
            if (!map.size) {
                delete cache[method];
            }
        });
        map.set(cacheKey, p);
        return p;
    }
    invokeApiCacheable(method, params = {}, options = {}) {
        var _a;
        var _b;
        if(options.failIfOffline && this.isOffline?.()) {
            const err = makeError('OFFLINE');
            err.handled = true;
            return Promise.reject(err);
        }
        const cache = (_a = (_b = this.apiPromisesCacheable)[method]) !== null && _a !== void 0 ? _a : (_b[method] = {});
        const queryJSON = JSON.stringify(params);
        let item = cache[queryJSON];
        if(item && (!options.override || !item.fulfilled)) {
            if(options.syncIfHasResult) {
                if(item.hasOwnProperty('result')) {
                    return item.result;
                } else if(item.hasOwnProperty('error')) {
                    throw item.error;
                }
            }
            return item.promise;
        }
        if(options.override) {
            if(item === null || item === void 0 ? void 0 : item.timeout) {
                clearTimeout(item.timeout);
                delete item.timeout;
            }
            delete options.override;
        }
        let timeout;
        if(options.cacheSeconds) {
            timeout = ctx.setTimeout(() => {
                if(cache[queryJSON] === item) {
                    delete cache[queryJSON];
                }
            }, options.cacheSeconds * 1000);
            delete options.cacheSeconds;
        }
        const promise = this.invokeApi(method, params, options);
        promise.then((result) => {
            item.result = result;
            item.fulfilled = true;
        }, (error) => {
            item.error = error;
            if(error?.type === 'OFFLINE' || error?.type === 'REQUEST_TIMEOUT') {
                if(item.timeout) {
                    clearTimeout(item.timeout);
                }
                if(cache[queryJSON] === item) {
                    delete cache[queryJSON];
                }
            }
        });
        item = cache[queryJSON] = {
            timestamp: Date.now(),
            fulfilled: false,
            timeout,
            promise,
            params
        };
        return promise;
    }
    clearCache(method, verify) {
        const cache = this.apiPromisesCacheable[method];
        if (cache) {
            for (const queryJSON in cache) {
                const item = cache[queryJSON];
                try {
                    if (verify(item.params)) {
                        if (item.timeout) {
                            clearTimeout(item.timeout);
                        }
                        delete cache[queryJSON];
                    }
                }
                catch (err) {
                    // this.log.error('clearCache error:', err, queryJSON, item);
                }
            }
        }
    }
    getConfig(overwrite) {
        if(this.config && (!overwrite || this.isOffline?.())) {
            return this.config;
        }
        return this.invokeApiSingleProcess({
            method: 'help.getConfig',
            params: {},
            processResult: (config) => {
                this.config = config;
                this.appStateManager?.pushToState?.('config', config);
                this.rootScope.dispatchEvent('config', config);
                return config;
            },
            processError: (error) => {
                if(this.config) {
                    return this.config;
                }
                throw error;
            },
            options: {overwrite, failIfOffline: !!this.config}
        });
    }
    applyAppConfig(appConfig, save) {
        var _a;
        this.appConfig = appConfig;
        ignoreRestrictionReasons((_a = appConfig.ignore_restriction_reasons) !== null && _a !== void 0 ? _a : []);
        if(save) {
            appConfig.cachedTime = Date.now();
            this.appStateManager.pushToState('appConfig', appConfig);
        }
        this.rootScope.dispatchEvent('app_config', appConfig);
        return appConfig;
    }
    getAppConfig(overwrite) {
        var _a;
        const hasCachedAppConfig = !!(this.appConfig && Object.keys(this.appConfig).length);
        if(hasCachedAppConfig && this.isOffline?.()) {
            return this.appConfig;
        }
        if(this.appConfig &&
            !overwrite &&
            (this.requestedAppConfig || (Date.now() - (this.appConfig.cachedTime || 0)) < 86400e3)) {
            return this.appConfig;
        }
        return this.invokeApiSingleProcess({
            method: 'help.getAppConfig',
            params: {
                hash: ((_a = this.appConfig) === null || _a === void 0 ? void 0 : _a.hash) || 0
            },
            processResult: async(helpAppConfig) => {
                this.requestedAppConfig = true;
                const config = helpAppConfig.config || this.appConfig;
                config.hash = helpAppConfig.hash || config.hash;
                return this.applyAppConfig(config, true);
            },
            processError: (error) => {
                if(hasCachedAppConfig) {
                    return this.appConfig;
                }
                throw error;
            },
            options: {overwrite, failIfOffline: hasCachedAppConfig}
        });
    }
    getTimezonesList() {
        return this.invokeApiCacheable('help.getTimezonesList', { hash: 0 }, { cacheSeconds: 86400, syncIfHasResult: true });
    }
    getInviteText() {
        return this.invokeApiSingle('help.getInviteText');
    }
    getRecentMeUrls(referer) {
        return this.invokeApiSingleProcess({
            method: 'help.getRecentMeUrls',
            params: {referer},
            processResult: (result) => {
                this.appPeersManager.saveApiPeers(result);
                return result;
            }
        });
    }
    // Bot-only endpoint: report pending update state to Telegram.
    setBotUpdatesStatus(pendingUpdatesCount, message) {
        return this.invokeApiSingle('help.setBotUpdatesStatus', {
            pending_updates_count: pendingUpdatesCount,
            message
        });
    }
    getLimit(type, isPremium) {
        return callbackify(this.getAppConfig(), (appConfig) => {
            isPremium !== null && isPremium !== void 0 ? isPremium : (isPremium = this.rootScope.premium);
            return readAppConfigLimit(appConfig, type, isPremium);
        });
    }
    async getLimits({premium} = {}) {
        const [appConfig, config] = await Promise.all([this.getAppConfig(), this.getConfig()]);
        return readLimits(appConfig, config, premium ?? this.rootScope.premium);
    }
    async getAvailability() {
        const appConfig = await this.getAppConfig();
        return readAvailability(appConfig);
    }
    async getFreeze() {
        const appConfig = await this.getAppConfig();
        return readFreeze(appConfig);
    }
    getPeerColors() {
        return this.apiManager.invokeApiCacheable('help.getPeerColors', { hash: 0 });
    }
    getPeerProfileColors() {
        return this.apiManager.invokeApiCacheable('help.getPeerProfileColors', { hash: 0 });
    }
    setThemeParams(themeParams) {
        this.themeParams = themeParams;
    }
    getThemeParams() {
        return this.themeParams;
    }
}
