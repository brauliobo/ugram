// just to include
import '@lib/polyfill';
import '@helpers/peerIdPolyfill';
import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';
import {setLocalCacheWorkerProvider} from '@/ugram/storage/localCacheWorkerClient';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
for(let accountNumber = 1; accountNumber <= 4; ++accountNumber) {
  getLocalCacheDb(accountNumber, {codec: telegramRecordCodec});
  setLocalCacheWorkerProvider(accountNumber, 'telegram');
}
import {registerProvider} from '@backend';
import {createTelegramProvider} from '@/backends/telegram/index';
registerProvider(createTelegramProvider(), {activate: true});
import cryptoWorker from '@lib/crypto/cryptoMessagePort';
import lottieMessagePort from '@lib/lottie/lottieMessagePort';
import App from '@config/app';
import { setEnvironment } from '@environment/utils';
import transportController from '@lib/mtproto/transports/controller';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import appManagersManager from '@appManagers/appManagersManager';
import listenMessagePort from '@helpers/listenMessagePort';
import { logger } from '@lib/logger';
import { getLogEntries, setLogBufferEnabled } from '@lib/debug/logsBuffer';
import toggleStorages from '@helpers/toggleStorages';
import appTabsManager from '@appManagers/appTabsManager';
import callbackify from '@helpers/callbackify';
import Modes from '@config/modes';
import { IS_WORKER } from '@helpers/context';
import commonStateStorage from '@lib/commonStateStorage';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import AppStorage from '@lib/storage';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import sessionStorage from '@lib/sessionStorage';
import CacheStorageController from '@lib/files/cacheStorage';
import { ApiManager } from '@appManagers/apiManager';
import { useAutoLock } from '@lib/mainWorker/useAutoLock';
import pushSingleManager from '@appManagers/pushSingleManager';
import { createBroadcastChannelWrapper } from '@lib/broadcastChannelWrapper';
import { unversionedMainBroadcastChannelName } from '@config/broadcastChannel';
import objectUrlRegistry from '@lib/mainWorker/objectUrlRegistry';
import SharedObjectUrlCache, {
    resetSharedObjectURLCaches,
    SHARED_OBJECT_URL_CACHE_LIMITS,
    touchSharedObjectURLs
} from '@lib/mainWorker/sharedObjectUrlCache';
const log = logger('MTPROTO');
// let haveState = false;
// pass isMaster=false so the non-master singleton lookup is correct when this
// module is imported into the main thread under Modes.noWorker (otherwise
// MTProtoMessagePort.MASTER_INSTANCE would be overwritten).
const port = new MTProtoMessagePort(false);
const backgroundObjectURLCache = new SharedObjectUrlCache({
    getOwner: (owner) => owner,
    maxBytes: SHARED_OBJECT_URL_CACHE_LIMITS.backgrounds.maxBytes,
    maxURLs: SHARED_OBJECT_URL_CACHE_LIMITS.backgrounds.maxURLs,
    onEvict: (owner, url) => {
        port.invokeExceptSource('sharedObjectURLUpdated', {owner, previousUrl: url});
    }
});
const mainBroadcastChannel = createBroadcastChannelWrapper(unversionedMainBroadcastChannelName);
let isLocked = true;
const singleManagers = {
    [pushSingleManager.name]: pushSingleManager
};
port.addMultipleEventsListeners({
    environment: (environment) => {
        setEnvironment(environment);
        if (import.meta.env.VITE_MTPROTO_AUTO && Modes.multipleTransports) {
            transportController.waitForWebSocket();
        }
    },
    crypto: ({ method, args }) => {
        return cryptoWorker.invokeCrypto(method, ...args);
    },
    getLogs: () => getLogEntries(),
    setLogBufferEnabled: (enabled) => setLogBufferEnabled(enabled),
    state: ({ state, resetStorages, pushedKeys, newVersion, oldVersion, userId, accountNumber, common, refetchStorages }) => {
        // if(haveState) {
        //   return;
        // }
        log('got state', accountNumber, state, pushedKeys);
        const appStateManager = appManagersManager.stateManagersByAccount[accountNumber];
        appStateManager.userId = userId;
        appStateManager.newVersion = newVersion;
        appStateManager.oldVersion = oldVersion;
        // * preserve self user
        if (userId && resetStorages.has('users')) {
            resetStorages.set('users', [userId]);
        }
        appStateManager.resetStoragesPromise.resolve({
            storages: resetStorages,
            refetch: refetchStorages,
            callback: async () => {
                const promises = [];
                const map = new Map();
                const pushedKeysCombined = [...pushedKeys];
                if (accountNumber === 1) {
                    for (const key in common) {
                        map.set(key, common[key]);
                        pushedKeysCombined.push(key); // ! unoptimized, but it's ok for now since it's only one key
                    }
                }
                for (const key in state) {
                    map.set(key, state[key]);
                }
                for (const [key, value] of map) {
                    const promise = appStateManager.pushToState(key, value, true, !pushedKeysCombined.includes(key));
                    promises.push(promise);
                }
                await Promise.all(promises);
            }
        });
        // Start initializing managers for this account as soon as its state arrives,
        // without blocking it behind unused accounts 2..4.
        if(userId || accountNumber === 1) {
            void appManagersManager.getManagersForAccount(accountNumber);
        }
        // haveState = true;
    },
    toggleStorages: ({ enabled, clearWrite }) => {
        return toggleStorages(enabled, clearWrite);
    },
    event: (payload, source) => {
        log('will redirect event', payload, source);
        port.invokeExceptSource('event', payload, source);
    },
    serviceWorkerOnline: (online) => {
        appManagersManager.isServiceWorkerOnline = online;
    },
    serviceWorkerPort: (payload, source, event) => {
        appManagersManager.onServiceWorkerPort(event);
        port.invokeVoid('receivedServiceMessagePort', undefined, source);
    },
    updateObjectURLPins: (updates, source) => {
        objectUrlRegistry.updateObjectURLPins(updates, source);
    },
    touchSharedObjectURLs: (urls) => {
        touchSharedObjectURLs(urls);
    },
    createSharedObjectURL: ({ blob, owner }) => {
        return backgroundObjectURLCache.getOrCreate(owner, blob);
    },
    // * Only worker-minted URLs (or non-blob strings) may be adopted here: a
    // * blob URL minted by a tab dies with that tab while the registry would
    // * keep serving it to the others.
    setSharedObjectURL: ({ url, owner }, source) => {
        const { previousUrl } = backgroundObjectURLCache.adopt(owner, url);
        port.invokeExceptSource('sharedObjectURLUpdated', { owner, previousUrl, url }, source);
    },
    releaseSharedObjectURL: ({ url, owner }) => {
        backgroundObjectURLCache.delete(owner, url);
    },
    setInterval: (timeout) => {
        const intervalId = setInterval(() => {
            port.invokeVoid('intervalCallback', intervalId);
        }, timeout);
        return intervalId;
    },
    clearInterval: (intervalId) => {
        clearInterval(intervalId);
    },
    terminate: () => {
        selfTerminate();
    },
    toggleUsingPasscode: async (payload, source) => {
        DeferredIsUsingPasscode.resolveDeferred(payload.isUsingPasscode);
        EncryptionKeyStore.save(payload.encryptionKey);
        await Promise.all([
            AppStorage.toggleEncryptedForAll(payload.isUsingPasscode),
            payload.isUsingPasscode ?
                sessionStorage.encryptEncryptable() :
                sessionStorage.decryptEncryptable()
        ]);
        pushSingleManager.registerAgain();
        await port.invokeExceptSourceAsync('toggleUsingPasscode', payload, source);
        isLocked = false;
    },
    changePasscode: async ({ toStore, encryptionKey }, source) => {
        await commonStateStorage.set({ passcode: toStore });
        EncryptionKeyStore.save(encryptionKey);
        await Promise.all([
            AppStorage.reEncryptEncrypted(),
            sessionStorage.reEncryptEncryptable()
        ]);
        await port.invokeExceptSourceAsync('saveEncryptionKey', encryptionKey, source);
    },
    isLocked: async (_, source) => {
        const isUsingPasscode = await DeferredIsUsingPasscode.isUsingPasscode();
        if (isUsingPasscode) {
            if (!isLocked) {
                await port.invoke('saveEncryptionKey', await EncryptionKeyStore.get(), undefined, source);
            }
            return isLocked;
        }
        return false;
    },
    toggleLockOthers: (value, source) => {
        isLocked = value;
        port.invokeExceptSource('toggleLock', value, source);
    },
    saveEncryptionKey: async (payload, source) => {
        EncryptionKeyStore.save(payload);
        isLocked = false;
        await port.invokeExceptSourceAsync('saveEncryptionKey', payload, source);
    },
    localStorageEncryptedProxy: (payload) => {
        return sessionStorage.encryptedStorageProxy(payload.type, ...payload.args);
    },
    toggleCacheStorage: async (enabled, source) => {
        CacheStorageController.temporarilyToggle(enabled);
        await port.invokeExceptSourceAsync('toggleCacheStorage', enabled, source);
    },
    resetEncryptableCacheStorages: () => {
        CacheStorageController.resetOpenEncryptableCacheStorages();
    },
    forceLogout: async () => {
        await ApiManager.forceLogOutAll();
    },
    toggleUninteruptableActivity: ({ activity, active }, source) => {
        autoLockControls.toggleUninteruptableActivity(source, activity, active);
    },
    singleManager: (payload) => {
        const manager = singleManagers[payload.name];
        // @ts-ignore
        return manager[payload.method](...payload.args);
    },
    disableCacheStoragesByNames: (names) => {
        CacheStorageController.temporarilyToggleByNames(names, false);
    },
    enableCacheStoragesByNames: (names) => {
        CacheStorageController.temporarilyToggleByNames(names, true);
    },
    resetOpenCacheStoragesByNames: (names) => {
        CacheStorageController.resetOpenStoragesByNames(names);
    }
    // socketProxy: (task) => {
    //   const socketTask = task.payload;
    //   const id = socketTask.id;
    //   const socketProxied = socketsProxied.get(id);
    //   if(socketTask.type === 'message') {
    //     socketProxied.dispatchEvent('message', socketTask.payload);
    //   } else if(socketTask.type === 'open') {
    //     socketProxied.dispatchEvent('open');
    //   } else if(socketTask.type === 'close') {
    //     socketProxied.dispatchEvent('close');
    //     socketsProxied.delete(id);
    //   }
    // },
});
log('MTProto start');
appManagersManager.registerThreadedWorkerPort('lottie', lottieMessagePort, App.lottieWorkers);
appManagersManager.start();
appTabsManager.start();
let isFirst = true;
function resetNotificationsCount() {
    Promise.resolve(commonStateStorage.set({
        pendingNotifications: {}
    })).catch(() => {});
}
const autoLockControls = useAutoLock({
    getIsLocked: () => isLocked,
    onLock: () => {
        mainBroadcastChannel.emitVoid('reload');
        selfTerminate();
    },
    getPort: () => port
});
appTabsManager.onTabStateChange = () => {
    const tabs = appTabsManager.getTabs();
    const areAllIdle = tabs.every((tab) => !!tab.state.idleStartTime);
    autoLockControls.setAreAllIdle(areAllIdle);
    if (!tabs.length && DeferredIsUsingPasscode.isUsingPasscodeUndeferred()) {
        selfTerminate();
    }
};
const onTabConnect = (source) => {
    objectUrlRegistry.registerSource(source);
    appTabsManager.addTab(source);
    if (isFirst) {
        isFirst = false;
        resetNotificationsCount();
    }
    else {
        callbackify(appManagersManager.getManagersByAccount(), (managers) => {
            for(const key in managers) {
                const accountNumber = key;
                try {
                    managers[accountNumber].thumbsStorage.mirrorAll(source);
                    managers[accountNumber].appAvatarsManager.mirrorAll(source);
                    managers[accountNumber].appPeersManager.mirrorAllPeers(source);
                    managers[accountNumber].appMessagesManager.mirrorAllMessages(source);
                } catch(err) {
                    log.error('onTabConnect mirror failed for account', accountNumber, err);
                }
            }
        });
    }
};
const onTabDisconnect = (source) => {
    objectUrlRegistry.releaseSource(source);
    appTabsManager.deleteTab(source);
    autoLockControls.removeTab(source);
};
// Auto-listen only when actually running inside a Worker context.
// In Modes.noWorker the proxy imports this module and drives connectInProcessTab
// manually; falling through to listenMessagePort's else-branch would attach
// `self` (the window) as a port and intercept unrelated window.postMessage.
if (IS_WORKER) {
    listenMessagePort(port, onTabConnect, onTabDisconnect);
}
// Used by apiManagerProxy in Modes.noWorker: feed it one end of a MessageChannel
// whose other end is attached to the proxy. Mirrors the SharedWorker `connect`
// flow but for an in-realm port pair.
export function connectInProcessTab(p) {
    var _a;
    port.attachListenPort(p);
    port.attachSendPort(p);
    (_a = p.start) === null || _a === void 0 ? void 0 : _a.call(p);
    onTabConnect(p);
}
function selfTerminate() {
    resetSharedObjectURLCaches();
    objectUrlRegistry.dispose();
    if (typeof (SharedWorkerGlobalScope) !== 'undefined') {
        self.close();
    }
}
