/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import MTPNetworker from '@lib/mtproto/networker';
import App from '@config/app';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import { AppManager } from '@appManagers/manager';
import AccountController from '@lib/accounts/accountController';
import bytesToHex from '@helpers/bytes/bytesToHex';
import { getEnvironment } from '@environment/utils';
export class NetworkerFactory extends AppManager {
    constructor() {
        super();
        this.networkers = [];
        this.language = navigator.language || App.langPackCode;
        this.hasSetLanguage = false;
        this.updatesProcessor = null;
        // public onConnectionStatusChange: (status: ConnectionStatusChange) => void = null;
        this.akStopped = false;
        this.name = 'NET-FACTORY';
    }
    removeNetworker(networker) {
        indexOfAndSplice(this.networkers, networker);
    }
    setUpdatesProcessor(callback) {
        this.updatesProcessor = callback;
    }
    getNetworker(options) {
        const networker = new MTPNetworker(Object.assign(Object.assign({}, options), { timeManager: this.timeManager, getInitConnectionParams: () => ({
                id: App.id,
                deviceModel: getEnvironment().USER_AGENT || 'Unknown UserAgent',
                systemVersion: navigator.platform || 'Unknown Platform',
                version: App.version + (App.isMainDomain ? ' ' + App.suffix : ''),
                systemLangCode: navigator.language || 'en',
                langPack: App.langPack,
                langCode: this.language
            }), getBaseDcId: () => this.apiManager.getBaseDcId(), createLogger: this.createLogger.bind(this), isForcedStopped: () => this.akStopped, updatesProcessor: (obj) => { var _a; return (_a = this.updatesProcessor) === null || _a === void 0 ? void 0 : _a.call(this, obj); }, onConnectionStatus: (status) => {
                this.rootScope.dispatchEvent('connection_status_change', status);
            }, onServerSalt: (serverSalt) => {
                AccountController.update(this.getAccountNumber(), {
                    [`dc${options.dcId}_server_salt`]: bytesToHex(serverSalt)
                });
            } }));
        this.networkers.push(networker);
        return networker;
    }
    startAll() {
        if (this.akStopped) {
            const stoppedNetworkers = this.networkers.filter((networker) => networker.isStopped());
            this.akStopped = false;
            this.updatesProcessor && this.updatesProcessor({ _: 'new_session_created' });
            for (const networker of stoppedNetworkers) {
                networker.sendPingDelayDisconnect();
                networker.scheduleRequest();
            }
        }
    }
    stopAll() {
        this.akStopped = true;
    }
    setLanguage(langCode) {
        const hadLanguage = Boolean(this.hasSetLanguage);
        this.hasSetLanguage = true;
        if (this.language === langCode) {
            return;
        }
        this.language = langCode;
        for (const networker of this.networkers) {
            if (!networker.isFileNetworker) {
                networker.connectionInited = false;
            }
        }
        if (hadLanguage) {
            this.rootScope.dispatchEvent('language_change', langCode);
        }
    }
    unsetConnectionInited() {
        for (const networker of this.networkers) {
            networker.connectionInited = false;
        }
    }
    forceReconnectTimeout() {
        for (const networker of this.networkers) {
            networker.forceReconnectTimeout();
        }
    }
    forceReconnect() {
        for (const networker of this.networkers) {
            if (!networker.isFileNetworker) {
                networker.forceReconnect();
                break;
            }
        }
    }
}
