var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ctx from '@environment/ctx';
import callbackify from '@helpers/callbackify';
import { ignoreRestrictionReasons } from '@helpers/restrictions';
import { AppManager } from '@appManagers/manager';
import rootScope from '@lib/rootScope';
export default class ApiManagerMethods extends AppManager {
    constructor() {
        super();
        this.hashes = {};
        this.apiPromisesSingleProcess = {};
        this.apiPromisesSingle = {};
        this.apiPromisesCacheable = {};
        this.afterMessageIdTemp = 0;
    }
    after() {
        this.rootScope.addEventListener('managers_ready', () => __awaiter(this, void 0, void 0, function* () {
            const appConfig = yield promise;
            this.applyAppConfig(appConfig, false);
        }), { once: true });
        const promise = this.appStateManager.getState().then((state) => {
            return state.appConfig;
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
        const q = method + '-' + JSON.stringify(params);
        const cache = this.apiPromisesSingle;
        if (cache[q]) {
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
        const { method, processResult, processError, params, options } = o;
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
        const cache = (_a = (_b = this.apiPromisesCacheable)[method]) !== null && _a !== void 0 ? _a : (_b[method] = {});
        const queryJSON = JSON.stringify(params);
        let item = cache[queryJSON];
        if (item && (!options.override || !item.fulfilled)) {
            if (options.syncIfHasResult) {
                if (item.hasOwnProperty('result')) {
                    return item.result;
                }
                else if (item.hasOwnProperty('error')) {
                    throw item.error;
                }
            }
            return item.promise;
        }
        if (options.override) {
            if (item === null || item === void 0 ? void 0 : item.timeout) {
                clearTimeout(item.timeout);
                delete item.timeout;
            }
            delete options.override;
        }
        let timeout;
        if (options.cacheSeconds) {
            timeout = ctx.setTimeout(() => {
                if (cache[queryJSON] === item) {
                    delete cache[queryJSON];
                }
            }, options.cacheSeconds * 1000);
            delete options.cacheSeconds;
        }
        const promise = this.invokeApi(method, params, options);
        const onResult = (result) => {
            item.result = result;
        };
        promise.then((result) => {
            item.result = result;
        }, (error) => {
            item.error = error;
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
        if (this.config && !overwrite) {
            return this.config;
        }
        return this.invokeApiSingleProcess({
            method: 'help.getConfig',
            params: {},
            processResult: (config) => {
                this.config = config;
                this.rootScope.dispatchEvent('config', config);
                return config;
            },
            options: { overwrite }
        });
    }
    applyAppConfig(appConfig, save) {
        var _a;
        this.appConfig = appConfig;
        ignoreRestrictionReasons((_a = appConfig.ignore_restriction_reasons) !== null && _a !== void 0 ? _a : []);
        if (save) {
            appConfig.cachedTime = Date.now();
            this.appStateManager.pushToState('appConfig', appConfig);
        }
        this.rootScope.dispatchEvent('app_config', appConfig);
        return appConfig;
    }
    getAppConfig(overwrite) {
        var _a;
        if (this.appConfig &&
            !overwrite &&
            (this.requestedAppConfig || (Date.now() - (this.appConfig.cachedTime || 0)) < 86400e3)) {
            return this.appConfig;
        }
        return this.invokeApiSingleProcess({
            method: 'help.getAppConfig',
            params: {
                hash: ((_a = this.appConfig) === null || _a === void 0 ? void 0 : _a.hash) || 0
            },
            processResult: (helpAppConfig) => __awaiter(this, void 0, void 0, function* () {
                this.requestedAppConfig = true;
                const config = helpAppConfig.config || this.appConfig;
                config.hash = helpAppConfig.hash || config.hash;
                return this.applyAppConfig(config, true);
            }),
            options: { overwrite }
        });
    }
    getTimezonesList() {
        return this.invokeApiCacheable('help.getTimezonesList', { hash: 0 }, { cacheSeconds: 86400, syncIfHasResult: true });
    }
    getLimit(type, isPremium) {
        return callbackify(this.getAppConfig(), (appConfig) => {
            const map = {
                pin: ['dialogs_pinned_limit_default', 'dialogs_pinned_limit_premium'],
                folderPin: ['dialogs_folder_pinned_limit_default', 'dialogs_folder_pinned_limit_premium'],
                folders: ['dialog_filters_limit_default', 'dialog_filters_limit_premium'],
                favedStickers: ['stickers_faved_limit_default', 'stickers_faved_limit_premium'],
                reactions: ['reactions_user_max_default', 'reactions_user_max_premium'],
                bio: ['about_length_limit_default', 'about_length_limit_premium'],
                topicPin: 'topics_pinned_limit',
                caption: ['caption_length_limit_default', 'caption_length_limit_premium'],
                chatlistInvites: ['chatlist_invites_limit_default', 'chatlist_invites_limit_premium'],
                chatlistsJoined: ['chatlists_joined_limit_default', 'chatlists_joined_limit_premium'],
                channels: ['channels_limit_default', 'channels_limit_premium'],
                links: ['channels_public_limit_default', 'channels_public_limit_premium'],
                gifs: ['saved_gifs_limit_default', 'saved_gifs_limit_premium'],
                folderPeers: ['dialog_filters_chats_limit_default', 'dialog_filters_chats_limit_premium'],
                uploadFileParts: ['upload_max_fileparts_default', 'upload_max_fileparts_premium'],
                recommendedChannels: ['recommended_channels_limit_default', 'recommended_channels_limit_premium'],
                savedPin: ['saved_dialogs_pinned_limit_default', 'saved_dialogs_pinned_limit_premium']
            };
            isPremium !== null && isPremium !== void 0 ? isPremium : (isPremium = this.rootScope.premium);
            const a = map[type];
            const key = Array.isArray(a) ? a[isPremium ? 1 : 0] : a;
            return appConfig[key];
        });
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
