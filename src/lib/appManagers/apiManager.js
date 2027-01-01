/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import sessionStorage from '@lib/sessionStorage';
import { constructTelegramWebSocketUrl, DcConfigurator } from '@lib/mtproto/dcConfigurator';
import deferredPromise from '@helpers/cancellablePromise';
import App from '@config/app';
import { MOUNT_CLASS_TO } from '@config/debug';
import { IDB } from '@lib/files/idb';
import {connectCdn} from '@lib/mtproto/cdn';
import CryptoWorker from '@lib/crypto/cryptoMessagePort';
import ctx from '@environment/ctx';
import noop from '@helpers/noop';
import Modes from '@config/modes';
import bytesFromHex from '@helpers/bytes/bytesFromHex';
import bytesToHex from '@helpers/bytes/bytesToHex';
import isObject from '@helpers/object/isObject';
import pause from '@helpers/schedulers/pause';
import ApiManagerMethods from '@appManagers/apiManagerMethods';
import { getEnvironment } from '@environment/utils';
import tsNow from '@helpers/tsNow';
import transportController from '@lib/mtproto/transports/controller';
import AccountController from '@lib/accounts/accountController';
import { AppStoragesManager } from '@appManagers/appStoragesManager';
import commonStateStorage from '@lib/commonStateStorage';
import CacheStorageController from '@lib/files/cacheStorage';
import makeError from '@helpers/makeError';
import EncryptedStorageLayer from '@lib/encryptedStorageLayer';
import { getCommonDatabaseState } from '@config/databases/state';
import { saveEncryptionKeyForHandoff } from '@lib/passcode/keyHandoff';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import { MTAuthKey } from '@lib/mtproto/authKey';
/**
 * To not be used in an ApiManager instance as there is no account number attached to it
 */
import globalRootScope from '@lib/rootScope';
import RepayRequestHandler from '@appManagers/utils/repayRequestHandler';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import {ConnectionState} from '@backend/model/kinds.js';
import {connectionState} from '@/backends/telegram/connection';
const PREMIUM_FILE_NETWORKERS_COUNT = 6;
const REGULAR_FILE_NETWORKERS_COUNT = 3;
const DESTROY_NETWORKERS = true;
const OFFLINE_BOOT_GRACE_MS = 4000;
export class ApiManager extends ApiManagerMethods {
    constructor() {
        super();
        this.name = 'API';
        this.cdnNetworkers = new Map();
        this.cachedNetworkers = {};
        this.gettingNetworkers = {};
        this.baseDcId = 0;
        this.transportType = Modes.transport;
        this.bootTimestamp = Date.now();
        this.bootGraceMs = OFFLINE_BOOT_GRACE_MS;
        this.networkOnlineOverride = undefined;
        this.baseDcConnectionStatus = undefined;
        this.hasEverConnected = false;
        this.failIfOfflineDeferreds = new Set();
        // * Make sure that the used autologin_token is no more than 10000 seconds old
        // * https://core.telegram.org/api/url-authorization
        const REFRESH_CONFIG_INTERVAL = (10000 - 30) * 1000;
        setInterval(() => {
            if(!this.isOffline()) {
                this.getConfig(true);
            }
        }, REFRESH_CONFIG_INTERVAL);
    }
    setNetworkOnline(online) {
        const wasOffline = this.isOffline();
        this.networkOnlineOverride = online === false ? false : undefined;
        if(this.isOffline()) {
            this.rejectFailIfOfflineRequests();
        } else if(wasOffline) {
            this.networkerFactory?.forceReconnect?.();
        }
    }
    isOffline() {
        if(this.networkOnlineOverride === false) {
            return true;
        }
        if(typeof navigator !== 'undefined' && navigator.onLine === false) {
            return true;
        }
        if(
            this.baseDcConnectionStatus === ConnectionStatus.Closed ||
            this.baseDcConnectionStatus === ConnectionStatus.TimedOut
        ) {
            if(this.hasEverConnected || (Date.now() - this.bootTimestamp) >= this.bootGraceMs) {
                return true;
            }
        }
        return false;
    }
    rejectFailIfOfflineRequests() {
        if(!this.failIfOfflineDeferreds.size) {
            return;
        }
        const pending = Array.from(this.failIfOfflineDeferreds);
        this.failIfOfflineDeferreds.clear();
        for(const deferred of pending) {
            if(!deferred.isFulfilled && !deferred.isRejected) {
                const err = makeError('OFFLINE');
                err.handled = true;
                deferred.reject(err);
            }
        }
    }
    after() {
        const result = super.after();
        if(typeof ctx !== 'undefined' && typeof ctx.addEventListener === 'function') {
            ctx.addEventListener('offline', () => {
                this.setNetworkOnline(false);
            });
            ctx.addEventListener('online', () => {
                this.setNetworkOnline(undefined);
                this.networkerFactory?.forceReconnect?.();
            });
        }
        this.rootScope.addEventListener('connection_status_change', (status) => {
            if(!status || status.isFileNetworker) {
                return;
            }
            if(this.baseDcId && status.dcId && status.dcId !== this.baseDcId) {
                return;
            }
            this.baseDcConnectionStatus = status.status;
            if(status.status === ConnectionStatus.Connected) {
                this.hasEverConnected = true;
            } else if(this.isOffline()) {
                this.rejectFailIfOfflineRequests();
            }
        });
        if (import.meta.env.VITE_MTPROTO_AUTO && Modes.multipleTransports) {
            transportController.addEventListener('transport', (transportType) => {
                this.changeTransportType(transportType);
            });
        }
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateConfig: () => {
                this.getConfig(true);
                this.getAppConfig(true);
            }
        });
        this.rootScope.addEventListener('user_auth', () => {
            if (this.config) { // refresh configs if had a config during authorization
                this.apiUpdatesManager.processLocalUpdate({ _: 'updateConfig' });
            }
        });
        this.rootScope.addEventListener('premium_toggle', (isPremium) => {
            this.iterateNetworkers(({ networker, connectionType, dcId, transportType }) => {
                if (connectionType === 'client' || transportType !== 'websocket') {
                    return;
                }
                const transport = networker.transport;
                if (!transport) {
                    this.log.error('wow what, no transport?', networker);
                    return;
                }
                if (transport.connection) {
                    const url = constructTelegramWebSocketUrl(dcId, connectionType, isPremium);
                    transport.changeUrl(url);
                }
            });
        });
        return result;
    }
    getTransportType(connectionType) {
        let transportType;
        if (import.meta.env.VITE_MTPROTO_HTTP_UPLOAD) {
            transportType = connectionType === 'upload' && getEnvironment().IS_SAFARI ? 'https' : 'websocket';
            // const transportType: TransportType = connectionType !== 'client' ? 'https' : 'websocket';
        }
        else {
            transportType = this.transportType;
        }
        return transportType;
    }
    iterateNetworkers(callback) {
        for (const transportType in this.cachedNetworkers) {
            const connections = this.cachedNetworkers[transportType];
            for (const connectionType in connections) {
                const dcs = connections[connectionType];
                for (const dcId in dcs) {
                    const networkers = dcs[dcId];
                    networkers.forEach((networker, idx, arr) => {
                        callback({
                            networker,
                            dcId: +dcId,
                            connectionType: connectionType,
                            transportType: transportType,
                            index: idx,
                            array: arr
                        });
                    });
                }
            }
        }
    }
    chooseServer(dcId, connectionType, transportType) {
        return this.dcConfigurator.chooseServer(dcId, connectionType, transportType, connectionType === 'client', this.rootScope.premium);
    }
    changeTransportType(transportType) {
        const oldTransportType = this.transportType;
        if (oldTransportType === transportType) {
            return;
        }
        this.log('changing transport from', oldTransportType, 'to', transportType);
        const oldObject = this.cachedNetworkers[oldTransportType];
        const newObject = this.cachedNetworkers[transportType];
        this.cachedNetworkers[transportType] = oldObject;
        this.cachedNetworkers[oldTransportType] = newObject;
        this.transportType = transportType;
        for (const oldGetKey in this.gettingNetworkers) {
            const promise = this.gettingNetworkers[oldGetKey];
            delete this.gettingNetworkers[oldGetKey];
            const newGetKey = oldGetKey.replace(oldTransportType, transportType);
            this.gettingNetworkers[newGetKey] = promise;
            this.log('changed networker getKey from', oldGetKey, 'to', newGetKey);
        }
        this.iterateNetworkers((info) => {
            const transportType = this.getTransportType(info.connectionType);
            const transport = this.chooseServer(info.dcId, info.connectionType, transportType);
            this.changeNetworkerTransport(info.networker, transport);
        });
    }
    async getBaseDcId() {
        if (this.baseDcId) {
            return this.baseDcId;
        }
        const accountData = await AccountController.get(this.getAccountNumber());
        const baseDcId = accountData.dcId;
        if (!this.baseDcId) {
            if (!baseDcId) {
                this.setBaseDcId(App.baseDcId);
            }
            else {
                this.baseDcId = baseDcId;
            }
        }
        return this.baseDcId;
    }
    async setUserAuth(userAuth) {
        if (typeof (userAuth) === 'string' || typeof (userAuth) === 'number') {
            userAuth = { dcID: 0, date: tsNow(true), id: userAuth.toPeerId(false) };
        }
        this.rootScope.dispatchEvent('user_auth', userAuth);
        if (!userAuth.dcID) {
            const baseDcId = await this.getBaseDcId();
            userAuth.dcID = baseDcId;
        }
        AccountController.update(this.getAccountNumber(), {
            date: userAuth.date,
            userId: userAuth.id,
            dcId: userAuth.dcID
        });
    }
    setBaseDcId(dcId) {
        const wasDcId = this.baseDcId;
        if (wasDcId && wasDcId === dcId) {
            return;
        }
        if (wasDcId) { // if migrated set ondrain
            this.getNetworker(wasDcId).then((networker) => {
                this.setOnDrainIfNeeded(networker);
            });
        }
        this.baseDcId = dcId;
        AccountController.update(this.getAccountNumber(), {
            dcId: this.baseDcId
        });
    }
    async getNormalizedConnectionStatus() {
        const baseDcId = (await this.getBaseDcId()) || App.baseDcId;
        const map = this.rootScope.getConnectionStatus();
        const entry = map === null || map === void 0 ? void 0 : map['NET-' + baseDcId];
        const status = entry ? connectionState(entry.status) : ConnectionState.CONNECTING;
        return Object.assign({
            status,
            offline: this.isOffline()
        }, (entry === null || entry === void 0 ? void 0 : entry.retryAt) !== undefined ? {retryAt: entry.retryAt} : {});
    }
    async logOut(migrateAccountTo) {
        if(this.requestSession.loggingOut) {
            return;
        }
        this.requestSession.loggingOut = true;
        const totalAccounts = await AccountController.getTotalAccounts();
        const accountNumber = this.getAccountNumber();
        const accountData = await AccountController.get(accountNumber);
        const logoutPromises = [];
        for (let dcId = 1; dcId <= 5; dcId++) {
            const key = `dc${dcId}_auth_key`;
            if (accountData[key]) {
                logoutPromises.push(this.invokeApi('auth.logOut', {}, {dcId, ignoreErrors: true}));
            }
        }
        let wasCleared = false; // Prevent double logout 2 accounts in a row
        const clear = async() => {
            if (wasCleared)
                return;
            wasCleared = true;
            this.baseDcId = undefined;
            // * totalAccounts can be 0 somehow
            if (totalAccounts <= 1 && accountNumber === 1 && !migrateAccountTo) {
                await Promise.all([
                    (async() => {
                        const keys = [
                            'account1',
                            'dc',
                            'server_time_offset',
                            'xt_instance',
                            'user_auth',
                            // 'state_id',
                            'k_build',
                            'auth_key_fingerprint'
                        ];
                        for (let i = 1; i <= 5; ++i) {
                            keys.push(`dc${i}_server_salt`);
                            keys.push(`dc${i}_auth_key`);
                            keys.push(`dc${i}_hash`); // only for WebA
                        }
                        return Promise.all(keys.map((key) => sessionStorage.delete(key)));
                    })(),
                    AppStoragesManager.clearAllStoresForAccount(1),
                    AppStoragesManager.clearSessionStores(),
                    commonStateStorage.clear(),
                    EncryptedStorageLayer.getInstance(getCommonDatabaseState(), 'localStorage__encrypted').clear(),
                    CacheStorageController.deleteAllStorages()
                ]);
            }
            else {
                await AccountController.shiftAccounts(accountNumber);
                await AppStoragesManager.shiftStorages(accountNumber);
                if (await DeferredIsUsingPasscode.isUsingPasscode()) {
                    // Keep the screen unlocked even if the user logs out — tab-scoped, never on disk
                    await saveEncryptionKeyForHandoff();
                }
            }
            IDB.closeDatabases();
            this.resetRequestSession();
            this.rootScope.dispatchEvent('logging_out', { accountNumber, migrateTo: migrateAccountTo });
        };
        setTimeout(clear, 1e3);
        // return;
        return Promise.all(logoutPromises).catch((error) => {
            error.handled = true;
        }).finally(clear) /* .then(() => {
          location.pathname = '/';
        }) */;
    }
    static async forceLogOutAll() {
        const clearAllStoresPromises = [1, 2, 3, 4]
            .map(accountNumber => AppStoragesManager.clearAllStoresForAccount(accountNumber));
        await Promise.all([
            sessionStorage.localStorageProxy('clear'),
            commonStateStorage.clear(),
            EncryptedStorageLayer.getInstance(getCommonDatabaseState(), 'localStorage__encrypted').clear(),
            ...clearAllStoresPromises,
            CacheStorageController.deleteAllStorages()
        ]);
        IDB.closeDatabases();
        globalRootScope.dispatchEvent('logging_out', {});
    }
    generateNetworkerGetKey(dcId, transportType, connectionType) {
        return [dcId, transportType, connectionType].join('-');
    }
    async getAuthKeyFromHex(authKeyHex) {
        const authKey = bytesFromHex(authKeyHex);
        return new MTAuthKey(authKey, (await CryptoWorker.invokeCrypto('sha1', authKey)).slice(-8));
    }
    async requestCdnFile(params, options) {
        const {dcId} = options;
        if(!this.cdnNetworkers.has(dcId)) {
            this.cdnNetworkers.set(dcId, connectCdn(this, dcId).catch((error) => {
                this.cdnNetworkers.delete(dcId);
                throw error;
            }));
        }
        const networker = await this.cdnNetworkers.get(dcId);
        const request = networker.wrapApiCall('upload.getCdnFile', params, options);
        networker.attachPromise(request, options);
        return request;
    }
    getNetworker(dcId, options = {}) {
        const connectionType = options.fileDownload ? 'download' : (options.fileUpload ? 'upload' : 'client');
        // const connectionType: ConnectionType = 'client';
        const transportType = this.getTransportType(connectionType);
        if (!this.cachedNetworkers[transportType]) {
            this.cachedNetworkers[transportType] = {
                client: {},
                download: {},
                upload: {}
            };
        }
        const cache = this.cachedNetworkers[transportType][connectionType];
        if (!(dcId in cache)) {
            cache[dcId] = [];
        }
        const networkers = cache[dcId];
        const maxNetworkers = connectionType === 'client' || transportType === 'https' ?
            1 :
            (this.rootScope.premium ? PREMIUM_FILE_NETWORKERS_COUNT : REGULAR_FILE_NETWORKERS_COUNT);
        if (networkers.length) {
            let networker = networkers[0];
            if (maxNetworkers > 1) {
                let onlineRequests = Infinity, onlineNetworker;
                let minRequests = Infinity, minNetworker;
                for (const networker of networkers) {
                    const { activeRequests, isOnline } = networker;
                    if (activeRequests < onlineRequests && isOnline) {
                        onlineRequests = activeRequests;
                        onlineNetworker = networker;
                    }
                    if (activeRequests < minRequests) {
                        minRequests = activeRequests;
                        minNetworker = networker;
                    }
                }
                if (networkers.length < maxNetworkers && onlineRequests) { // * if all instances are busy and can create a new one
                    networker = undefined;
                }
                else if (onlineNetworker) {
                    networker = onlineNetworker;
                }
                else { // * if all instances are offline
                    networker = minNetworker;
                }
            }
            if (networker) {
                return Promise.resolve(networker);
            }
        }
        let getKey = this.generateNetworkerGetKey(dcId, transportType, connectionType);
        if (this.gettingNetworkers[getKey]) {
            return this.gettingNetworkers[getKey];
        }
        const ak = `dc${dcId}_auth_key`;
        const ss = `dc${dcId}_server_salt`;
        if (!ApiManager.fillTimeManagerOffsetPromise) {
            ApiManager.fillTimeManagerOffsetPromise = sessionStorage.get('server_time_offset').then((timeOffset) => {
                if (timeOffset) {
                    this.timeManager.timeOffset = timeOffset;
                }
            }, () => { });
            this.timeManager.onTimeOffsetChange = (timeOffset) => {
                sessionStorage.set({
                    server_time_offset: timeOffset
                });
            };
        }
        let transport = this.chooseServer(dcId, connectionType, transportType);
        return this.gettingNetworkers[getKey] = AccountController
            .get(this.getAccountNumber())
            .then((accountData) => [accountData[ak], accountData[ss]])
            .then(async([authKeyHex, serverSaltHex]) => {
            await ApiManager.fillTimeManagerOffsetPromise;
            let networker, error, onTransport;
            let permanent, temporary;
            if ((authKeyHex === null || authKeyHex === void 0 ? void 0 : authKeyHex.length) === 512) {
                if ((serverSaltHex === null || serverSaltHex === void 0 ? void 0 : serverSaltHex.length) !== 16) {
                    serverSaltHex = 'AAAAAAAAAAAAAAAA';
                }
                permanent = {
                    authKey: await this.getAuthKeyFromHex(authKeyHex),
                    serverSalt: bytesFromHex(serverSaltHex)
                };
                temporary = await this.authorizer.auth(dcId, true);
            }
            else {
                try { // if no saved state
                    [permanent, temporary] = await Promise.all([this.authorizer.auth(dcId, false), this.authorizer.auth(dcId, true)]);
                    authKeyHex = bytesToHex(permanent.authKey.key);
                    serverSaltHex = bytesToHex(permanent.serverSalt);
                    AccountController.update(this.getAccountNumber(), {
                        [ak]: authKeyHex,
                        [ss]: serverSaltHex
                    });
                }
                catch (_error) {
                    error = _error;
                }
            }
            if (!error) {
                const auth = temporary !== null && temporary !== void 0 ? temporary : permanent;
                networker = this.networkerFactory.getNetworker({
                    dcId,
                    permAuthKey: permanent.authKey,
                    authKey: auth.authKey,
                    serverSalt: auth.serverSalt,
                    isFileDownload: connectionType === 'download',
                    isFileUpload: connectionType === 'upload'
                });
                if (temporary)
                    onTransport = async() => {
                        await networker.wrapBindAuthKeyCall(temporary.authKey.expiresAt);
                        // await networker.wrapApiCall('help.getConfig', {});
                        // await pause(1000000);
                    };
            }
            // ! cannot get it before this promise because simultaneous changeTransport will change nothing
            const newTransportType = this.getTransportType(connectionType);
            if (newTransportType !== transportType) {
                getKey = this.generateNetworkerGetKey(dcId, newTransportType, connectionType);
                transport.destroy();
                DcConfigurator.removeTransport(this.dcConfigurator.chosenServers, transport);
                if (networker) {
                    transport = this.chooseServer(dcId, connectionType, newTransportType);
                }
                this.log('transport has been changed during authorization from', transportType, 'to', newTransportType);
            }
            /* networker.onConnectionStatusChange = (online) => {
              console.log('status:', online);
            }; */
            delete this.gettingNetworkers[getKey];
            if (error) {
                this.log('get networker error', error, error.stack);
                throw error;
            }
            this.changeNetworkerTransport(networker, transport);
            // onTransport && await onTransport?.();
            networkers.unshift(networker);
            this.setOnDrainIfNeeded(networker);
            return networker;
        });
    }
    getNetworkerVoid(dcId) {
        return this.getNetworker(dcId).then(noop, noop);
    }
    changeNetworkerTransport(networker, transport) {
        const oldTransport = networker.transport;
        if (oldTransport) {
            DcConfigurator.removeTransport(this.dcConfigurator.chosenServers, oldTransport);
        }
        networker.changeTransport(transport);
    }
    onNetworkerDrain(networker) {
        this.log('networker drain', networker.dcId);
        networker.onDrain = undefined;
        this.changeNetworkerTransport(networker);
        networker.destroy();
        this.networkerFactory.removeNetworker(networker);
        DcConfigurator.removeTransport(this.cachedNetworkers, networker);
    }
    setOnDrainIfNeeded(networker) {
        if (!DESTROY_NETWORKERS || networker.onDrain) {
            return;
        }
        const checkPromise = networker.isFileNetworker ?
            Promise.resolve(true) :
            this.getBaseDcId().then((baseDcId) => networker.dcId !== baseDcId);
        checkPromise.then((canRelease) => {
            if (networker.onDrain) {
                return;
            }
            if (canRelease) {
                networker.onDrain = () => this.onNetworkerDrain(networker);
                networker.setDrainTimeout();
            }
        });
    }
    setUpdatesProcessor(callback) {
        this.networkerFactory.setUpdatesProcessor(callback);
    }
    invokeApi(method, params = {}, options = {}) {
        const session = this.requestSession;
        const request = method === 'upload.getCdnFile' ? this.requestCdnFile(params, options) :
            this.performApiRequest(method, params, options, session);
        if(method === 'auth.logOut') {
            return request;
        }
        const result = deferredPromise();
        request.then(
            (value) => {
                if(!session.loggingOut) result.resolve(value);
            },
            (error) => {
                if(!session.loggingOut) result.reject(error);
            }
        );
        return result;
    }
    performApiRequest(method, params, options, session) {
        const deferred = deferredPromise();
        if(options.failIfOffline && this.isOffline()) {
            const err = makeError('OFFLINE');
            err.handled = true;
            deferred.reject(err);
            return deferred;
        }
        if(options.failIfOffline) {
            this.failIfOfflineDeferreds.add(deferred);
            deferred.catch(noop).finally(() => {
                this.failIfOfflineDeferreds.delete(deferred);
            });
        }
        if(typeof options.timeoutMs === 'number' && options.timeoutMs > 0) {
            const timeoutId = ctx.setTimeout(() => {
                if(!deferred.isFulfilled && !deferred.isRejected) {
                    const err = makeError(this.isOffline() ? 'OFFLINE' : 'REQUEST_TIMEOUT');
                    err.handled = true;
                    deferred.reject(err);
                }
            }, options.timeoutMs);
            deferred.catch(noop).finally(() => {
                clearTimeout(timeoutId);
            });
        }
        let { afterMessageId, prepareTempMessageId } = options;
        if (prepareTempMessageId) {
            const forget = () => delete this.afterMessageTempIds[prepareTempMessageId];
            deferred.then(forget, forget);
        }
        if (MOUNT_CLASS_TO) {
            const startTime = Date.now();
            const interval = ctx.setInterval(() => {
                if (!cachedNetworker || !cachedNetworker.isStopped()) {
                    this.log.error('Request is still processing:', method, params, options, 'time:', (Date.now() - startTime) / 1000);
                }
                // this.cachedUploadNetworkers[2].requestMessageStatus();
            }, 5e3);
            deferred.catch(noop).finally(() => {
                clearInterval(interval);
            });
        }
        const rejectPromise = async(error) => {
            if(session.loggingOut) {
                throw error;
            }
            if (!error) {
                error = makeError('ERROR_EMPTY');
            }
            else if (!isObject(error)) {
                error = makeError(undefined, error);
            }
            if ((error.code === 401 && error.type === 'SESSION_REVOKED') ||
                (error.code === 406 && error.type === 'AUTH_KEY_DUPLICATED')) {
                this.logOut();
            }
            if (options.ignoreErrors) {
                throw error;
            }
            if (error.code === 406) {
                error.handled = true;
            }
            if (!options.noErrorBox) {
                // error.stack = stack || (error.originalError && error.originalError.stack) || error.stack || (new Error()).stack;
                setTimeout(() => {
                    if(!session.loggingOut && !error.handled) {
                        if (error.code === 401) {
                            this.logOut();
                        }
                        else {
                            // ErrorService.show({error: error}); // WARNING
                        }
                        error.handled = true;
                    }
                }, 100);
            }
            throw error;
        };
        let dcId;
        let cachedNetworker;
        // const stack = (new Error()).stack || 'empty stack';
        const performRequest = () => {
            if(session.loggingOut && method !== 'auth.logOut') {
                return;
            }
            if (afterMessageId) {
                const after = this.afterMessageTempIds[afterMessageId];
                if (after) {
                    options.afterMessageId = after.messageId;
                }
            }
            const promise = cachedNetworker.wrapApiCall(method, params, options);
            if (prepareTempMessageId) {
                this.afterMessageTempIds[prepareTempMessageId] = {
                    messageId: options.messageId,
                    promise: deferred
                };
            }
            return promise.catch((error) => {
                var _a;
                if(session.loggingOut) {
                    throw error;
                }
                if (error.type !== 'FILE_REFERENCE_EXPIRED' && error.type !== 'FILE_REFERENCE_INVALID' /*  && error.type !== 'MSG_WAIT_FAILED' */) {
                    this.log.error('Error', error.code, error.type, this.baseDcId, dcId, method, params);
                }
                if (error.code === 401 && this.baseDcId === dcId) {
                    if (error.type !== 'SESSION_PASSWORD_NEEDED') {
                        AccountController.update(this.getAccountNumber(), {
                            dcId: undefined
                        });
                    }
                    throw error;
                }
                else if (error.code === 401 && this.baseDcId && dcId !== this.baseDcId) {
                    if (this.cachedExportPromise[dcId] === undefined) {
                        const promise = new Promise((exportResolve, exportReject) => {
                            this.invokeApi('auth.exportAuthorization', { dc_id: dcId }, { noErrorBox: true }).then((exportedAuth) => {
                                this.invokeApi('auth.importAuthorization', {
                                    id: exportedAuth.id,
                                    bytes: exportedAuth.bytes
                                }, { dcId, noErrorBox: true }).then(exportResolve, exportReject);
                            }, exportReject);
                        });
                        this.cachedExportPromise[dcId] = promise;
                    }
                    return this.cachedExportPromise[dcId].then(() => performRequest());
                }
                else if (error.code === 303) {
                    const newDcId = +error.type.match(/^(PHONE_MIGRATE_|NETWORK_MIGRATE_|USER_MIGRATE_|STATS_MIGRATE_)(\d+)/)[2];
                    if (newDcId !== dcId) {
                        if (options.dcId) {
                            options.dcId = newDcId;
                        }
                        else {
                            this.setBaseDcId(newDcId);
                        }
                        return this.invokeApi(method, params, options);
                    }
                }
                else if (error.code === 400 && error.type.indexOf('FILE_MIGRATE') === 0) {
                    const newDcId = +error.type.match(/^(FILE_MIGRATE_)(\d+)/)[2];
                    if (newDcId !== dcId) {
                        options.dcId = newDcId;
                        return this.invokeApi(method, params, options);
                    }
                    else {
                        throw error;
                    }
                }
                else if (error.code === 400 && error.type === 'CONNECTION_NOT_INITED') {
                    this.networkerFactory.unsetConnectionInited();
                    return performRequest();
                }
                else if (!options.rawError && error.code === 420 && !error.type.includes('SLOWMODE_WAIT') && error.type !== 'FROZEN_METHOD_INVALID') {
                    const match = error.type.match(/^FLOOD_WAIT_(\d+)/) || error.type.match(/_(\d+)_?/);
                    let waitTime;
                    if (match) {
                        waitTime = +match[1];
                    }
                    if (error.type.includes('FLOOD_PREMIUM_WAIT')) {
                        Promise.all([
                            this.getAppConfig(),
                            this.appStateManager.getState()
                        ]).then(([appConfig, state]) => {
                            const timestamp = tsNow(true);
                            const shouldShowToast = (timestamp - (state.shownUploadSpeedTimestamp || 0)) >= appConfig.upload_premium_speedup_notify_period;
                            if (!shouldShowToast) {
                                return;
                            }
                            this.appStateManager.pushToState('shownUploadSpeedTimestamp', timestamp);
                            this.rootScope.dispatchEvent('file_speed_limited', {
                                increaseTimes: (options.fileUpload ? appConfig.upload_premium_speedup_upload : appConfig.upload_premium_speedup_download) || 10,
                                isUpload: !!options.fileUpload
                            });
                        });
                    }
                    waitTime || (waitTime = 1);
                    if (waitTime > ((_a = options.floodMaxTimeout) !== null && _a !== void 0 ? _a : 60) && !options.prepareTempMessageId) {
                        throw error;
                    }
                    return pause(waitTime /* (waitTime + 5) */ * 1000).then(() => performRequest());
                }
                else if (!options.rawError && ['MSG_WAIT_FAILED', 'MSG_WAIT_TIMEOUT'].includes(error.type)) {
                    const after = this.afterMessageTempIds[afterMessageId];
                    afterMessageId = undefined;
                    delete options.afterMessageId;
                    if (after)
                        return after.promise.then(() => performRequest());
                    else
                        return performRequest();
                }
                else if (!options.rawError && error.code === 500 && !String(error.type || '').startsWith('TL_PARSE_ERROR')) {
                    const now = Date.now();
                    if (options.stopTime) {
                        if (now >= options.stopTime) {
                            throw error;
                        }
                    }
                    options.waitTime = options.waitTime ? Math.min(60, options.waitTime * 1.5) : 1;
                    return pause(options.waitTime * 1000).then(() => performRequest());
                }
                else if (error.type === 'UNKNOWN' || error.type === 'MTPROTO_CLUSTER_INVALID') { // cluster invalid - request from regular user to premium endpoint
                    return pause(1000).then(() => performRequest());
                }
                else {
                    if (RepayRequestHandler.canHandleError(error))
                        error = RepayRequestHandler.attachInvokeArgsToError(error, [method, params, options]);
                    throw error;
                }
            });
        };
        let p;
        if (dcId = (options.dcId || this.baseDcId)) {
            p = this.getNetworker(dcId, options);
        }
        else {
            p = this.getBaseDcId().then((baseDcId) => this.getNetworker(dcId = baseDcId, options));
        }
        p.then((networker) => {
            cachedNetworker = networker;
            const promise = performRequest();
            cachedNetworker.attachPromise(deferred, options);
            return promise;
        })
            .then(deferred.resolve.bind(deferred))
            .catch(rejectPromise)
            .catch(deferred.reject.bind(deferred));
        return deferred;
    }
}
