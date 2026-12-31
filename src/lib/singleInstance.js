/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import App from '@config/app';
import { MOUNT_CLASS_TO } from '@config/debug';
import tabId from '@config/tabId';
import IS_SHARED_WORKER_SUPPORTED from '@environment/sharedWorkerSupport';
import EventListenerBase from '@helpers/eventListenerBase';
import idleController from '@helpers/idleController';
import { getCurrentAccount } from '@lib/accounts/getCurrentAccount';
import { logger } from '@lib/logger';
import rootScope from '@lib/rootScope';
import sessionStorage from '@lib/sessionStorage';
import apiManagerProxy from '@lib/apiManagerProxy';
const CHECK_INSTANCE_INTERVAL = 5000;
const MULTI_TAB_BUILD_CHECK_INTERVAL = 60000;
const DEACTIVATE_TIMEOUT = 30000;
const MULTIPLE_TABS_THRESHOLD = 20000;
const IS_MULTIPLE_TABS_SUPPORTED = IS_SHARED_WORKER_SUPPORTED;
export class SingleInstance extends EventListenerBase {
    constructor() {
        super(false);
        this.log = logger('INSTANCE');
        this.onMyClient = () => {
            this.activateInstance();
            rootScope.managers.all.networkerFactory.startAll();
            this.log.warn('activated our client');
        };
        this.onOtherClient = () => {
            this.deactivateInstance('otherClient');
            rootScope.managers.all.networkerFactory.stopAll();
            this.log.warn('deactivated our client');
        };
        this.clearInstance = () => {
            if (this.masterInstance && !this.deactivated) {
                this.log.warn('clear master instance');
                sessionStorage.delete('xt_instance');
            }
        };
        this.checkInstance = async(idle = idleController.isIdle) => {
            if(this.deactivated) {
                return;
            }
            const time = Date.now();
            const newInstance = {
                id: this.instanceId,
                idle,
                time,
                accountNumber: getCurrentAccount()
            };
            if(IS_MULTIPLE_TABS_SUPPORTED) {
                const build = (await sessionStorage.get('k_build', false)) ?? App.build;
                if(build > App.build) {
                    this.masterInstance = false;
                    rootScope.managers.all.networkerFactory.stopAll();
                    this.deactivateInstance('version');
                    apiManagerProxy.toggleStorages(false, false);
                    return;
                }
                // Only write xt_instance on startup or idle-state transitions in SharedWorker mode,
                // avoiding continuous 5s readwrite IndexedDB commits across all open account tabs.
                if(this.lastReportedIdle !== idle) {
                    this.lastReportedIdle = idle;
                    sessionStorage.set({xt_instance: newInstance});
                }
                return;
            }
            const [curInstance, build = App.build] = await Promise.all([
                sessionStorage.get('xt_instance', false),
                sessionStorage.get('k_build', false)
            ]);
            if(build > App.build) {
                this.masterInstance = false;
                rootScope.managers.all.networkerFactory.stopAll();
                this.deactivateInstance('version');
                apiManagerProxy.toggleStorages(false, false);
                return;
            }
            // this.log('check instance', newInstance, curInstance)
            if (!idle ||
                !curInstance ||
                curInstance.id === this.instanceId ||
                curInstance.time < (time - MULTIPLE_TABS_THRESHOLD)) {
                sessionStorage.set({ xt_instance: newInstance });
                if (!this.masterInstance) {
                    this.masterInstance = true;
                    rootScope.managers.all.networkerFactory.startAll();
                    this.log.warn('now master instance', newInstance);
                }
                this.clearDeactivateTimeout();
            }
            else if (this.masterInstance) {
                this.masterInstance = false;
                rootScope.managers.all.networkerFactory.stopAll();
                this.log.warn('now idle instance', newInstance);
                this.deactivateTimeout || (this.deactivateTimeout = window.setTimeout(() => this.deactivateInstance('tabs'), DEACTIVATE_TIMEOUT));
            }
        };
        this.log = logger('INSTANCE');
        this.instanceId = tabId;
    }
    get deactivatedReason() {
        return this.deactivated;
    }
    start() {
        if (this.started) {
            return;
        }
        this.started = true;
        this.listenOtherClients();
        this.reset();
        idleController.addEventListener('change', this.checkInstance);
        apiManagerProxy.setInterval(
            this.checkInstance,
            IS_MULTIPLE_TABS_SUPPORTED ? MULTI_TAB_BUILD_CHECK_INTERVAL : CHECK_INSTANCE_INTERVAL
        );
        try {
            document.documentElement.addEventListener('beforeunload', this.clearInstance);
        }
        catch (e) { }
        return this.checkInstance();
    }
    listenOtherClients() {
        if (typeof (BroadcastChannel) === 'undefined') {
            this.log.warn('BroadcastChannel is not supported');
            return;
        }
        const channel = this.interclientBroadcastChannel = new BroadcastChannel(App.interclientBroadcastChannel);
        channel.addEventListener('message', (event) => {
            (event.data === App.suffix ? this.onMyClient : this.onOtherClient)();
        });
    }
    sendClientInterclient() {
        if (this.interclientBroadcastChannel) {
            this.interclientBroadcastChannel.postMessage(App.suffix);
        }
    }
    reset() {
        this.masterInstance = false;
        this.clearDeactivateTimeout();
        this.deactivated = undefined;
        this.sendClientInterclient(); // * should work for both cases when 'tabs' or 'otherClient'
    }
    activateInstance() {
        if (this.deactivated) {
            this.reset();
            this.checkInstance(false);
            this.dispatchEvent('activated');
        }
    }
    deactivateInstance(reason) {
        if (this.masterInstance || this.deactivated) {
            return;
        }
        this.log.warn('deactivate', reason);
        this.clearDeactivateTimeout();
        this.deactivated = reason;
        this.dispatchEvent('deactivated', reason);
    }
    clearDeactivateTimeout() {
        if (this.deactivateTimeout) {
            clearTimeout(this.deactivateTimeout);
            this.deactivateTimeout = 0;
        }
    }
}
const singleInstance = new SingleInstance();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.singleInstance = singleInstance);
export default singleInstance;
