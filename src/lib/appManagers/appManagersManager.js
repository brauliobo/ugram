var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ServiceMessagePort from '@lib/serviceWorker/serviceMessagePort';
import App from '@config/app';
import { MOUNT_CLASS_TO } from '@config/debug';
import callbackify from '@helpers/callbackify';
import deferredPromise from '@helpers/cancellablePromise';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import lottieMessagePort from '@lib/lottie/lottieMessagePort';
import { THREADED_WORKER_TYPES } from '@lib/threadedWorkerTypes';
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
        for (const { type, superMessagePort, threads } of THREADED_WORKER_TYPES.map((type) => {
            return {
                type,
                superMessagePort: type === 'crypto' ? cryptoMessagePort : lottieMessagePort,
                threads: type === 'crypto' ? App.cryptoWorkers : App.lottieWorkers
            };
        })) {
            this.threadedSharedWorkers[type] = {
                urls: [],
                attached: 0,
                promise: deferredPromise(),
                superMessagePort,
                threads
            };
            this.threadedSharedWorkers[type].promise.then(() => {
                this.threadedSharedWorkers[type].promise = undefined;
            });
        }
        this.stateManagersByAccount = {
            1: new AppStateManager(1),
            2: new AppStateManager(2),
            3: new AppStateManager(3),
            4: new AppStateManager(4)
        };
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
    start() {
        const port = MTProtoMessagePort.getInstance();
        port.addEventListener('manager', ({ name, method, args, accountNumber }) => {
            return callbackify(this.getManagersByAccount(), (managersByAccount) => {
                if (accountNumber === undefined) {
                    const results = [];
                    for (const accountNumber in managersByAccount) {
                        const managers = managersByAccount[+accountNumber];
                        const manager = managers[name];
                        // @ts-ignore
                        results.push(manager[method](...args));
                    }
                    return results.some((result) => result instanceof Promise) ? Promise.all(results) : results;
                }
                const managers = managersByAccount[accountNumber];
                const manager = managers[name];
                // @ts-ignore
                return manager[method](...args);
            });
        });
        port.addEventListener('threadedPort', (type, source, event) => {
            var _a;
            const threadedWorker = this.threadedSharedWorkers[type];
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
            const { urls, threads } = this.threadedSharedWorkers[type];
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
        rootScope.addEventListener('account_logged_in', (_a) => __awaiter(this, [_a], void 0, function* ({ accountNumber, userId }) {
            for (let i = 1; i < accountNumber; i++) {
                const otherAccountNumber = i;
                const accountData = yield AccountController.get(otherAccountNumber);
                if (accountData.userId === userId) {
                    const managersByAccount = yield this.getManagersByAccount();
                    managersByAccount[accountNumber].apiManager.logOut(otherAccountNumber);
                }
            }
        }));
        rootScope.addEventListener('logging_out', ({ accountNumber }) => {
            releaseSharedObjectURLsWhere((owner) => {
                const details = parseObjectUrlOwner(owner);
                return !!details &&
                    details.namespace !== 'threaded-worker' &&
                    (accountNumber === undefined || details.parts[0] === accountNumber);
            });
        });
    }
    createManagers() {
        return __awaiter(this, void 0, void 0, function* () {
            const promises = [1, 2, 3, 4].map((accountNumber) => __awaiter(this, void 0, void 0, function* () {
                const stateManager = this.stateManagersByAccount[accountNumber];
                const appStoragesManager = new AppStoragesManager(accountNumber, stateManager.resetStoragesPromise);
                yield Promise.all([
                    // new Promise(() => {}),
                    appStoragesManager.loadStorages(),
                    // In Modes.noWorker the crypto worker is never spawned — the registry
                    // is imported into the main realm and cryptoMessagePort short-circuits
                    // same-realm callers via invokeCryptoNew's early-out. There's nothing
                    // to wait for and the threadedPort handshake never resolves, so skip.
                    Modes.noWorker ? Promise.resolve() : this.threadedSharedWorkers.crypto.promise
                ]);
                const managers = yield createManagers(appStoragesManager, stateManager, accountNumber, stateManager.userId);
                return [
                    accountNumber,
                    managers
                ];
            }));
            const accountNumberToManagersPairs = yield Promise.all(promises);
            this.managersByAccount = Object.fromEntries(accountNumberToManagersPairs);
            return this.managersByAccount;
        });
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
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        const { docId, dcId, offset, limit, accountNumber } = payload;
                        return managersByAccount[accountNumber].appDocsManager.requestDocPart(docId, dcId, offset, limit);
                    });
                },
                cancelFilePartRequests: ({ docId, accountNumber }) => {
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        return managersByAccount[accountNumber].appDocsManager.cancelDocPartsRequests(docId);
                    });
                },
                requestRtmpState({ call, accountNumber }) {
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        return managersByAccount[accountNumber].appGroupCallsManager.fetchRtmpState(call);
                    });
                },
                requestRtmpPart(payload) {
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        const { request, dcId, accountNumber } = payload;
                        return managersByAccount[accountNumber].appGroupCallsManager.fetchRtmpPart(request, dcId);
                    });
                },
                requestDoc(payload) {
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        const { docId, accountNumber } = payload;
                        return managersByAccount[accountNumber].appDocsManager.getDoc(docId);
                    });
                },
                downloadDoc(payload) {
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        const { docId, accountNumber } = payload;
                        const appDocsManager = managersByAccount[accountNumber].appDocsManager;
                        const doc = appDocsManager.getDoc(docId);
                        return appDocsManager.downloadDoc(doc);
                    });
                },
                requestAltDocsByDoc(payload) {
                    return callbackify(appManagersManager.getManagersByAccount(), (managersByAccount) => {
                        const { docId, accountNumber } = payload;
                        const { appDocsManager } = managersByAccount[accountNumber];
                        return appDocsManager.getAltDocsByDocument(docId);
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
