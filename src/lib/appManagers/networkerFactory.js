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
        const networker = new MTPNetworker({
            ...options,
            timeManager: this.timeManager,
            getInitConnectionParams: () => ({
                id: App.id,
                deviceModel: options.isCdn ? 'n/a' : getEnvironment().USER_AGENT || 'Unknown UserAgent',
                systemVersion: options.isCdn ? 'n/a' : navigator.platform || 'Unknown Platform',
                version: App.version + (App.isMainDomain && !options.isCdn ? ' ' + App.suffix : ''),
                systemLangCode: options.isCdn ? 'en' : navigator.language || 'en',
                langPack: options.isCdn ? '' : App.langPack,
                langCode: options.isCdn ? 'en' : this.language
            }),
            getBaseDcId: () => this.apiManager.getBaseDcId(),
            createLogger: this.createLogger.bind(this),
            isForcedStopped: () => this.akStopped,
            updatesProcessor: options.isCdn ? undefined : (obj) => this.updatesProcessor?.(obj),
            onConnectionStatus: (status) => this.rootScope.dispatchEvent('connection_status_change', status),
            onServerSalt: options.isCdn ? undefined : (serverSalt) => {
                AccountController.update(this.getAccountNumber(), {
                    [`dc${options.dcId}_server_salt`]: bytesToHex(serverSalt)
                });
            }
        });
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
        const isSwitch = this.hasSetLanguage;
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
        if (isSwitch) {
            this.rootScope.dispatchEventSingle('language_change', langCode);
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
