import ServiceMessagePort from '@lib/serviceWorker/serviceMessagePort';
import App from '@config/app';
import { MOUNT_CLASS_TO } from '@config/debug';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import { AppStoragesManager } from '@appManagers/appStoragesManager';
import createManagers from '@appManagers/createManagers';
import AppStateManager from '@appManagers/appStateManager';
import rootScope from '@lib/rootScope';
import AccountController from '@lib/accounts/accountController';
import pushSingleManager from '@appManagers/pushSingleManager';
import Modes from '@config/modes';
import objectUrlRegistry from '@lib/mainWorker/objectUrlRegistry';
import { makeObjectUrlOwner, parseObjectUrlOwner } from '@helpers/objectUrlUtils';
import { releaseSharedObjectURLsWhere } from '@lib/mainWorker/sharedObjectUrlCache';
// for testing cases without video streaming
const CAN_USE_SERVICE_WORKER = !Modes.noServiceWorker;
export class AppManagersManager {
    constructor() {
        this._isServiceWorkerOnline = CAN_USE_SERVICE_WORKER;
        this.threadedSharedWorkers = {};
        this.registerThreadedWorkerPort('crypto', cryptoMessagePort, App.cryptoWorkers);
        this.stateManagersByAccount = {
            1: new AppStateManager(1),
            2: new AppStateManager(2),
            3: new AppStateManager(3),
            4: new AppStateManager(4)
        };
        this.managersPromisesByAccount = {};
        this.managersReadyByAccount = {};
        const managersByAccountAsArray = Object.values(this.stateManagersByAccount);
        managersByAccountAsArray.forEach((stateManager) => {
            stateManager.onSettingsUpdate = (settingsValue) => {
                managersByAccountAsArray.forEach((stateManagerToUpdate) => {
                    if (stateManager !== stateManagerToUpdate)
                        stateManagerToUpdate.updateLocalState('settings', settingsValue);
                });
            };
        });
    }
    registerThreadedWorkerPort(type, superMessagePort, threads) {
        if(!type || !superMessagePort) {
            throw new Error(`Threaded worker port "${type}" requires a superMessagePort`);
        }
        const entry = {
            urls: [],
            attached: 0,
            promise: deferredPromise(),
            superMessagePort,
            threads
        };
        entry.promise.then(() => {
            entry.promise = undefined;
        });
        this.threadedSharedWorkers[type] = entry;
    }
    start() {
        const port = MTProtoMessagePort.getInstance();
        port.addEventListener('manager', ({ name, method, args, accountNumber }) => {
            if(accountNumber !== undefined) {
                return callbackify(this.getManagersForAccount(accountNumber), (managers) => {
                    const manager = managers[name];
                    // @ts-ignore
                    return manager[method](...args);
                });
            }
            return callbackify(this.getManagersByAccount(), (managersByAccount) => {
                const results = [];
                for (const accNum in managersByAccount) {
                    const managers = managersByAccount[+accNum];
                    const manager = managers[name];
                    // @ts-ignore
                    results.push(manager[method](...args));
                }
                return results.some((result) => result instanceof Promise) ? Promise.all(results) : results;
            });
        });
        port.addEventListener('threadedPort', (type, source, event) => {
            var _a;
            const threadedWorker = this.threadedSharedWorkers[type];
            if(!threadedWorker) {
                throw new Error(`Threaded worker port "${type}" has not been registered`);
            }
            const port = event.ports[0];
            // A threaded worker can post its MessagePort before createProxyWorkerURLs
            // has populated urls, so cap by the configured thread count instead.
            if (threadedWorker.attached >= threadedWorker.threads) {
                port.close();
                return;
            }
            ++threadedWorker.attached;
            threadedWorker.superMessagePort.attachPort(port);
            (_a = threadedWorker.promise) === null || _a === void 0 ? void 0 : _a.resolve();
        });
        port.addEventListener('createProxyWorkerURLs', ({ originalUrl, blob, type }) => {
            const threadedWorker = this.threadedSharedWorkers[type];
            if(!threadedWorker) {
                throw new Error(`Threaded worker port "${type}" has not been registered`);
            }
            const { urls, threads } = threadedWorker;
            let length = urls.length;
            if (!length) {
                urls.push(originalUrl);
                ++length;
            }
            const maxLength = threads;
            if (length === maxLength) {
                return urls;
            }
            const newURLs = new Array(maxLength - length).fill(undefined).map((_, index) => {
                const owner = makeObjectUrlOwner('threaded-worker', type, length + index);
                return objectUrlRegistry.createShared(blob, owner);
            });
            urls.push(...newURLs);
            return urls;
        });
        rootScope.addEventListener('account_logged_in', async({ accountNumber, userId }) => {
            for (let i = 1; i < accountNumber; i++) {
                const otherAccountNumber = i;
                const accountData = await AccountController.get(otherAccountNumber);
                if (accountData.userId === userId) {
                    const managersByAccount = await this.getManagersByAccount();
                    managersByAccount[accountNumber].apiManager.logOut(otherAccountNumber);
                }
            }
        });
        rootScope.addEventListener('logging_out', ({ accountNumber }) => {
            releaseSharedObjectURLsWhere((owner) => {
                const details = parseObjectUrlOwner(owner);
                return !!details &&
                    details.namespace !== 'threaded-worker' &&
                    (accountNumber === undefined || details.parts[0] === accountNumber);
            });
        });
    }
    async createManagersForAccount(accountNumber) {
        const stateManager = this.stateManagersByAccount[accountNumber];
        const appStoragesManager = new AppStoragesManager(accountNumber, stateManager.resetStoragesPromise);
        await Promise.all([
            appStoragesManager.loadStorages(),
            // In Modes.noWorker the crypto worker is never spawned — the registry
            // is imported into the main realm and cryptoMessagePort short-circuits
            // same-realm callers via invokeCryptoNew's early-out. There's nothing
            // to wait for and the threadedPort handshake never resolves, so skip.
            Modes.noWorker ? Promise.resolve() : this.threadedSharedWorkers.crypto.promise
        ]);
        const managers = await createManagers(appStoragesManager, stateManager, accountNumber, stateManager.userId);
        this.managersReadyByAccount[accountNumber] = managers;
        return managers;
    }
    getManagersForAccount(accountNumber) {
        const ready = this.managersReadyByAccount[accountNumber];
        if(ready) {
            return ready;
        }
        return this.managersPromisesByAccount[accountNumber] ??= this.createManagersForAccount(accountNumber);
    }
    async createManagers() {
        const pairs = await Promise.all([1, 2, 3, 4].map(async(accountNumber) => [
            accountNumber,
            await this.getManagersForAccount(accountNumber)
        ]));
        this.managersByAccount = Object.fromEntries(pairs);
        return this.managersByAccount;
    }
    getManagersByAccount() {
        var _a;
        return (_a = this.managersByAccount) !== null && _a !== void 0 ? _a : (this.managersByAccount = this.createManagers());
    }
    get isServiceWorkerOnline() {
        return this._isServiceWorkerOnline;
    }
    set isServiceWorkerOnline(value) {
        this._isServiceWorkerOnline = CAN_USE_SERVICE_WORKER ? value : false;
    }
    getServiceMessagePort() {
        return this._isServiceWorkerOnline ? this.serviceMessagePort : undefined;
    }
    onServiceWorkerPort(event) {
        if (this.serviceMessagePort) {
            this.serviceMessagePort.detachPort(this._serviceMessagePort);
            this._serviceMessagePort = undefined;
        }
        else {
            this.serviceMessagePort = new ServiceMessagePort();
            this.serviceMessagePort.addMultipleEventsListeners({
                requestFilePart: (payload) => {
                    return callbackify(appManagersManager.getManagersForAccount(payload.accountNumber), (managers) => {
                        const { docId, dcId, offset, limit } = payload;
                        return managers.appDocsManager.requestDocPart(docId, dcId, offset, limit);
                    });
                },
                cancelFilePartRequests: ({ docId, accountNumber }) => {
                    return callbackify(appManagersManager.getManagersForAccount(accountNumber), (managers) => {
                        return managers.appDocsManager.cancelDocPartsRequests(docId);
                    });
                },
                requestRtmpState({ call, accountNumber }) {
                    return callbackify(appManagersManager.getManagersForAccount(accountNumber), (managers) => {
                        return managers.appGroupCallsManager.fetchRtmpState(call);
                    });
                },
                requestRtmpPart(payload) {
                    return callbackify(appManagersManager.getManagersForAccount(payload.accountNumber), (managers) => {
                        const { request, dcId } = payload;
                        return managers.appGroupCallsManager.fetchRtmpPart(request, dcId);
                    });
                },
                requestDoc(payload) {
                    return callbackify(appManagersManager.getManagersForAccount(payload.accountNumber), (managers) => {
                        return managers.appDocsManager.getDoc(payload.docId);
                    });
                },
                downloadDoc(payload) {
                    return callbackify(appManagersManager.getManagersForAccount(payload.accountNumber), (managers) => {
                        const doc = managers.appDocsManager.getDoc(payload.docId);
                        return managers.appDocsManager.downloadDoc(doc);
                    });
                },
                requestAltDocsByDoc(payload) {
                    return callbackify(appManagersManager.getManagersForAccount(payload.accountNumber), (managers) => {
                        return managers.appDocsManager.getAltDocsByDocument(payload.docId);
                    });
                },
                decryptPush(payload) {
                    return pushSingleManager.decryptPush(payload.p, payload.keyIdBase64);
                }
            });
        }
        // * port can be undefined in the future
        if (this._serviceMessagePort = event.ports[0]) {
            this.serviceMessagePort.attachPort(this._serviceMessagePort);
        }
    }
}
const appManagersManager = new AppManagersManager();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.appManagersManager = appManagersManager);
export default appManagersManager;
