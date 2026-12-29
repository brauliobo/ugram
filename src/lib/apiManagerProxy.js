import rootScope from '@lib/rootScope';
import webpWorkerController from '@lib/webp/webpWorkerController';
import DEBUG, { MOUNT_CLASS_TO } from '@config/debug';
import sessionStorage from '@lib/sessionStorage';
import { writeEncryptionKeyHandoff } from '@lib/passcode/keyHandoff';
import webPushApiManager from '@lib/webPushApiManager';
import telegramMeWebManager from '@lib/telegramMeWebManager';
import pause from '@helpers/schedulers/pause';
import ENVIRONMENT from '@environment/index';
import loadStateForAllAccountsOnce from '@appManagers/utils/state/loadState';
import opusDecodeController from '@lib/opusDecodeController';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import IS_SHARED_WORKER_SUPPORTED from '@environment/sharedWorkerSupport';
import { IS_SAFARI } from '@environment/userAgent';
import toggleStorages from '@helpers/toggleStorages';
import idleController from '@helpers/idleController';
import ServiceMessagePort from '@lib/serviceWorker/serviceMessagePort';
import deferredPromise from '@helpers/cancellablePromise';
import { makeWorkerURL } from '@helpers/setWorkerProxy';
import ServiceWorkerURL from '../../sw?worker&url';
import MainWorkerURL from './mainWorker/index.worker.js?worker&url';
import setDeepProperty, { joinDeepPath, splitDeepPath } from '@helpers/object/setDeepProperty';
import getThumbKey from '@lib/storages/utils/thumbs/getThumbKey';
import { NULL_PEER_ID, TEST_NO_STREAMING, THUMB_TYPE_FULL } from '@appManagers/constants';
import generateEmptyThumb from '@lib/storages/utils/thumbs/generateEmptyThumb';
import getStickerThumbKey from '@lib/storages/utils/thumbs/getStickerThumbKey';
import callbackify from '@helpers/callbackify';
import isLegacyMessageId from '@appManagers/utils/messageId/isLegacyMessageId';
import {forgetLoadedURL} from '@helpers/dom/loadedUrlCache';
import {touchSharedObjectURL} from '@helpers/objectUrl';
import {isObjectURL} from '@helpers/objectUrlUtils';
import {setAppStateSilent} from '@stores/appState';
import getObjectKeysAndSort from '@helpers/object/getObjectKeysAndSort';
import {getPeer as getStoredPeer, reconcilePeer, reconcilePeers} from '@stores/peers';
import { getCurrentAccount } from '@lib/accounts/getCurrentAccount';
import { createProxiedManagersForAccount } from '@lib/getProxiedManagers';
import noop from '@helpers/noop';
import AccountController from '@lib/accounts/accountController';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import I18n from '@lib/langPack';
import { NOTIFICATION_BADGE_PATH } from '@config/notifications';
import { createAppURLForAccount } from '@lib/accounts/createAppURLForAccount';
import { setAppSettingsSilent } from '@stores/appSettings';
import createNotificationImage from '@helpers/createNotificationImage';
import PasscodeLockScreenController from '@components/passcodeLock/passcodeLockScreenController';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import CacheStorageController from '@lib/files/cacheStorage';
import getDeepProperty from '@helpers/object/getDeepProperty';
import { _changeHistoryStorageKey, _deleteHistoryStorage, _iterateHistoryStorages, _useHistoryStorage } from '@stores/historyStorages';
import { reconcileCommunityDialog, reconcileCommunityDialogs, reconcileCommunityFull, reconcileCommunityFulls, reconcileCommunityPeerLinkRequests, reconcileCommunityPeerLinkRequestsState } from '@stores/communities';
import {getDialog as getMirroredDialog, getForumTopic as getMirroredForumTopic, parseDialogListKey, reconcileDialog, reconcileDialogList, reconcileDialogLists, reconcileDialogs} from '@stores/dialogs';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import hasRights from '@appManagers/utils/chats/hasRights';
import isObject from '@helpers/object/isObject';
import SlicedArray from '@helpers/slicedArray';
import { createHistoryStorageSearchSlicedArray } from '@appManagers/utils/messages/createHistoryStorage';
import tabId from '@config/tabId';
import Modes from '@config/modes';
import appNavigationController from '@components/appNavigationController';
import { createBroadcastChannelWrapper } from './broadcastChannelWrapper';
import { unversionedMainBroadcastChannelName } from '@config/broadcastChannel';
import { createCacheStorageThreadedControls, deleteObjectURLMirrorValue, reconcileObjectURLMirrorSnapshot, reconcileObjectURLMirrorValue } from './apiManagerProxyUtils';
import { THREADED_WORKER_PROTOCOL_QUERY_PARAM, THREADED_WORKER_PROTOCOL_VERSION } from '@lib/threadedWorkerTypes';
export class ApiManagerProxy extends MTProtoMessagePort {
    constructor() {
        super();
        this.closeMTProtoWorker = noop;
        this.sharedObjectURLUpdateListeners = new Set();
        this.folderUnreadCountCache = new Map();
        this.folderUnreadCacheGeneration = 0;
        this.pendingFolderUnreadBatches = new Map();
        this.inFlightFolderUnread = new Map();
        this.peerLocalMutedCache = new Map();
        this.pendingPeerLocalMuted = new Map();
        this.peerLocalMutedCacheGeneration = 0;
        this.forumTopicCache = new Map();
        this.pendingForumTopics = new Map();
        this.forumTopicCacheGeneration = 0;
        this.customEmojiDocCache = new Map();
        this.avatarPhotoIds = {};
        this.onLanguageChange = (language) => {
            rootScope.managers.all.networkerFactory.setLanguage(language);
            rootScope.managers.appAttachMenuBotsManager.onLanguageChange();
        };
        this.onMirrorTask = (payload) => {
            var _a, _b, _c, _d;
            var _e;
            const { name, key, value, accountNumber } = payload;
            if (payload.previousUrl) {
                forgetLoadedURL(payload.previousUrl);
            }
            (_a = payload.previousUrls) === null || _a === void 0 ? void 0 : _a.forEach(forgetLoadedURL);
            const isSettingsUpdate = name === 'state' && key === 'settings';
            if (!isSettingsUpdate && accountNumber !== getCurrentAccount())
                return;
            const result = (_c = (_b = this.processMirrorTaskMap)[name]) === null || _c === void 0 ? void 0 : _c.call(_b, payload);
            if (result === false) {
                return;
            }
            if (payload.batch) {
                const mirror = (_d = (_e = this.mirrors)[name]) !== null && _d !== void 0 ? _d : (_e[name] = {});
                const batchValue = value || {};
                for (const batchKey in batchValue) {
                    if (batchValue[batchKey] === undefined) {
                        delete mirror[batchKey];
                    }
                    else {
                        mirror[batchKey] = batchValue[batchKey];
                    }
                }
                return;
            }
            if (!payload.hasOwnProperty('key')) {
                this.mirrors[name] = value;
                return;
            }
            const mirror = (_d = (_e = this.mirrors)[name]) !== null && _d !== void 0 ? _d : (_e[name] = {});
            setDeepProperty(mirror, key, value, true);
        };
        this.mirrors = {
            state: undefined,
            thumbs: {},
            stickerThumbs: {},
            availableReactions: undefined,
            messages: {},
            groupedMessages: {},
            peers: {},
            communityFull: {},
            communityDialogs: {},
            communityPeerLinkRequests: {},
            avatars: {},
            historyStorage: undefined,
            dialogs: {}
        };
        this.pushSingleManager = this.createSingleManagerProxy('pushSingleManager');
        const reconcileObjectURLMirror = (payload) => {
            if (!payload.key) {
                reconcileObjectURLMirrorSnapshot(this.mirrors[payload.name], payload.value, payload.name === 'thumbs' ? 2 : 1);
                return false;
            }
            reconcileObjectURLMirrorValue(this.mirrors[payload.name], payload.key, payload.value);
            return false;
        };
        this.processMirrorTaskMap = {
            stickerThumbs: reconcileObjectURLMirror,
            thumbs: reconcileObjectURLMirror,
            avatars: (payload) => {
                // * snapshot mirror from worker (e.g. second tab connect): merge string URLs
                // * without overwriting in-flight tab promises, and forget removed URLs.
                if(!payload.key) {
                    const next = payload.value || {};
                    const current = this.mirrors.avatars;
                    for(const peerId in current) {
                        const saved = current[peerId];
                        const nextSaved = next[peerId];
                        for(const size in saved) {
                            const existing = saved[size];
                            if(typeof existing === 'string' && (!nextSaved || nextSaved[size] !== existing)) {
                                forgetLoadedURL(existing);
                                if(!nextSaved || !(size in nextSaved)) {
                                    delete saved[size];
                                    delete this.avatarPhotoIds[peerId]?.[size];
                                }
                            }
                        }
                        if(!Object.keys(saved).length) {
                            delete current[peerId];
                            delete this.avatarPhotoIds[peerId];
                        }
                    }
                    for(const peerId in next) {
                        const saved = current[peerId] || (current[peerId] = {});
                        for(const size in next[peerId]) {
                            if(!(saved[size] instanceof Promise)) {
                                saved[size] = next[peerId][size];
                            }
                        }
                    }
                    return false;
                }
                // * deletions must prune emptied per-peer containers, and must not
                // * create a container for a peer this tab never cached
                if(payload.key && payload.value === undefined) {
                    deleteObjectURLMirrorValue(this.mirrors.avatars, payload.key);
                    deleteObjectURLMirrorValue(this.avatarPhotoIds, payload.key);
                    return false;
                }
            },
            messages: (payload) => {
                var _a, _b;
                var _c;
                if (!payload.key) { // * mirroring all messages at once
                    for (const key in payload.value) {
                        for (const mid in payload.value[key]) {
                            this.processMirrorTaskMap.messages({
                                name: payload.name,
                                accountNumber: payload.accountNumber,
                                key: joinDeepPath(key, mid),
                                value: payload.value[key][mid]
                            });
                        }
                    }
                    return;
                }
                const message = payload.value;
                let mid, groupedId;
                if (message) {
                    mid = message.mid;
                    groupedId = message.grouped_id;
                }
                else {
                    const [key, _mid] = splitDeepPath(payload.key);
                    mid = +_mid;
                    const previousMessage = (_a = this.mirrors.messages[key]) === null || _a === void 0 ? void 0 : _a[mid];
                    if (!previousMessage) {
                        return;
                    }
                    groupedId = previousMessage.grouped_id;
                }
                if (!groupedId) {
                    return;
                }
                const map = (_b = (_c = this.mirrors.groupedMessages)[groupedId]) !== null && _b !== void 0 ? _b : (_c[groupedId] = new Map());
                if (!message) {
                    map.delete(mid);
                    if (!map.size) {
                        delete this.mirrors.groupedMessages[groupedId];
                    }
                }
                else {
                    map.set(mid, message);
                }
            },
            state: (payload) => {
                if (payload.key) {
                    setAppStateSilent(payload.key, payload.value);
                    rootScope.dispatchEventSingle('app_state_cache_update', payload.key);
                }
                else {
                    console.error(payload);
                }
            },
            peers: (payload) => {
                if (payload.key) {
                    const peerId = payload.key.toPeerId();
                    reconcilePeer(peerId, payload.value);
                    rootScope.dispatchEventSingle('peer_cache_update', peerId);
                }
                else {
                    reconcilePeers(payload.value);
                    rootScope.dispatchEventSingle('peer_cache_update');
                }
            },
            dialogs: (payload) => {
                const notifySettingsChanged = (prev, next) => {
                    const prevNs = prev?.notify_settings;
                    const nextNs = next?.notify_settings;
                    return prevNs?.mute_until !== nextNs?.mute_until || prevNs?.silent !== nextNs?.silent;
                };
                if(payload.batch) {
                    const batchValue = payload.value || {};
                    for(const batchKey in batchValue) {
                        const prev = this.mirrors.dialogs[batchKey];
                        const next = batchValue[batchKey];
                        if(notifySettingsChanged(prev, next)) {
                            this.invalidatePeerLocalMutedCache(payload.accountNumber, batchKey.toPeerId());
                        }
                    }
                    reconcileDialogs(batchValue);
                }
                else if(payload.key) {
                    const prev = this.mirrors.dialogs[payload.key];
                    if(notifySettingsChanged(prev, payload.value)) {
                        this.invalidatePeerLocalMutedCache(payload.accountNumber, payload.key.toPeerId());
                    }
                    reconcileDialog(payload.key.toPeerId(), payload.value);
                }
                else {
                    this.invalidatePeerLocalMutedCache(payload.accountNumber);
                    reconcileDialogs(payload.value || {});
                }
            },
            dialogLists: (payload) => {
                if(payload.batch) {
                    const batchValue = payload.value || {};
                    for(const fullKey in batchValue) {
                        const {kind, key} = parseDialogListKey(fullKey);
                        if(kind === 'topics') {
                            this.invalidateForumTopicCacheByTopicKey(payload.accountNumber, key);
                        }
                        reconcileDialogList(kind, key, batchValue[fullKey]);
                    }
                }
                else if(payload.key) {
                    const {kind, key} = parseDialogListKey(payload.key);
                    if(kind === 'topics') {
                        this.invalidateForumTopicCacheByTopicKey(payload.accountNumber, key);
                    }
                    reconcileDialogList(kind, key, payload.value);
                }
                else {
                    this.invalidateForumTopicCache(payload.accountNumber);
                    reconcileDialogLists(payload.value || {});
                }
            },
            communityFull: (payload) => {
                this.invalidateFolderUnreadCountCache(payload.accountNumber);
                this.invalidatePeerLocalMutedCache(payload.accountNumber);
                if(payload.key) {
                    reconcileCommunityFull(payload.key.toChatId(), payload.value);
                }
                else {
                    reconcileCommunityFulls(payload.value);
                }
            },
            communityDialogs: (payload) => {
                this.invalidateFolderUnreadCountCache(payload.accountNumber);
                this.invalidatePeerLocalMutedCache(payload.accountNumber);
                if(payload.key) {
                    reconcileCommunityDialog(payload.key.toChatId(), payload.value);
                }
                else {
                    reconcileCommunityDialogs(payload.value);
                }
            },
            communityPeerLinkRequests: (payload) => {
                if (payload.key) {
                    reconcileCommunityPeerLinkRequestsState(payload.key.toChatId(), payload.value);
                }
                else {
                    reconcileCommunityPeerLinkRequests(payload.value);
                }
            },
            historyStorage: (payload) => {
                if (!payload.key) { // * mirroring all history storages at once
                    for (const key in payload.value) {
                        const historyStorage = payload.value[key];
                        const [, setHistoryStorage] = _useHistoryStorage(key);
                        if (historyStorage.searchHistorySerialized) {
                            setHistoryStorage('searchHistory', SlicedArray.fromJSON(historyStorage.searchHistorySerialized));
                            delete historyStorage.searchHistorySerialized;
                        }
                        else {
                            setHistoryStorage('history', SlicedArray.fromJSON(historyStorage.historySerialized));
                            delete historyStorage.historySerialized;
                        }
                        setHistoryStorage(historyStorage);
                    }
                    return false;
                }
                const splittedKey = splitDeepPath(payload.key);
                const [historyStorageKey, property, smth1, smth2] = splittedKey;
                const [historyStorage, setHistoryStorage] = _useHistoryStorage(historyStorageKey);
                if (property === 'delete') {
                    this.clearHistoryStorage(historyStorageKey, [historyStorage, setHistoryStorage], true);
                }
                else if (property === 'key') {
                    _changeHistoryStorageKey(historyStorageKey, payload.value);
                    setHistoryStorage('key', payload.value);
                }
                else if (property === 'slices') {
                    // @ts-ignore
                    (historyStorage.searchHistory || historyStorage.history).slices[+smth1][smth2](...payload.value);
                }
                else if (property === 'history' || property === 'searchHistory') {
                    let slicedArray = historyStorage.searchHistory || historyStorage.history;
                    if (!slicedArray) {
                        slicedArray = property === 'searchHistory' ? createHistoryStorageSearchSlicedArray() : new SlicedArray();
                        setHistoryStorage(property, slicedArray);
                    }
                    // @ts-ignore
                    slicedArray[smth1](...payload.value);
                }
                else {
                    setHistoryStorage(property, payload.value);
                }
                return false;
            }
        };
        this.tabState = {
            accountNumber: getCurrentAccount(),
            chatPeerIds: [],
            idleStartTime: 0,
            id: tabId
        };
        this.intervals = new Map();
        this.log('constructor');
        if (!import.meta.env.VITE_MTPROTO_SW) {
            this.registerWorker();
        }
        this.registerServiceWorker();
        this.registerCryptoWorker();
        const commonEventNames = new Set([
            'language_change',
            'settings_updated',
            'theme_changed',
            'theme_change',
            'background_change',
            'logging_out',
            'notification_count_update',
            'account_logged_in',
            'notification_cancel',
            'notification_cancel_up_to',
            'toggle_using_passcode'
        ]);
        // const perf = performance.now();
        this.addMultipleEventsListeners({
            convertWebp: ({ fileName, bytes }) => {
                return webpWorkerController.convert(fileName, bytes);
            },
            convertOpus: ({ fileName, bytes }) => {
                return opusDecodeController.pushDecodeTask(bytes, false).then((result) => result.bytes);
            },
            event: ({ name, args, accountNumber }) => {
                const isDifferentAccount = accountNumber && accountNumber !== getCurrentAccount();
                if (!commonEventNames.has(name) && isDifferentAccount)
                    return;
                if(name === 'folder_unread') {
                    this.primeFolderUnreadCountCache(accountNumber, args?.[0]);
                }
                else if(
                    name === 'dialog_unread' ||
                    name === 'dialog_drop' ||
                    name === 'dialog_flush' ||
                    name === 'dialogs_multiupdate' ||
                    name === 'filter_update' ||
                    name === 'filter_delete' ||
                    name === 'filter_order' ||
                    name === 'state_cleared'
                ) {
                    this.invalidateFolderUnreadCountCache(accountNumber);
                    if(name === 'dialog_unread' || name === 'dialog_drop' || name === 'dialog_flush') {
                        const dialog = args?.[0]?.dialog ?? args?.[0];
                        this.invalidateForumTopicCache(accountNumber, dialog?.peerId);
                    }
                    else if(name === 'dialogs_multiupdate' || name === 'state_cleared') {
                        this.invalidateForumTopicCache(accountNumber);
                    }
                    if(name === 'state_cleared') {
                        this.invalidatePeerLocalMutedCache(accountNumber);
                        this.customEmojiDocCache?.clear();
                    }
                }
                else if(name === 'dialog_notify_settings') {
                    const dialog = args?.[0];
                    this.invalidatePeerLocalMutedCache(accountNumber, dialog?.peerId);
                    this.invalidateForumTopicCache(accountNumber, dialog?.peerId);
                }
                else if(
                    name === 'notify_settings' ||
                    name === 'notify_settings_reset' ||
                    name === 'notify_peer_type_settings'
                ) {
                    this.invalidatePeerLocalMutedCache(accountNumber);
                }
                else if(name === 'dialog_topic_update' || name === 'botforum_pending_topic_created') {
                    const payload = args?.[0];
                    this.invalidateForumTopicCache(accountNumber, payload?.peerId);
                }
                // @ts-ignore
                rootScope.dispatchEventSingle(name, ...args);
            },
            localStorageProxy: (payload) => {
                return sessionStorage.localStorageProxy(payload.type, ...payload.args);
            },
            passcodeKeyHandoff: (payload) => {
                writeEncryptionKeyHandoff(payload);
            },
            mirror: this.onMirrorTask,
            sharedObjectURLUpdated: (update) => {
                if (update.previousUrl) {
                    forgetLoadedURL(update.previousUrl);
                }
                this.sharedObjectURLUpdateListeners.forEach((listener) => listener(update));
            },
            receivedServiceMessagePort: () => {
                this.log.warn('mtproto worker received service message port');
            },
            tabsUpdated: (payload) => {
                this.allTabStates = payload;
                rootScope.dispatchEvent('notification_count_update');
            },
            callNotification: async(payload) => {
                const { accountNumber } = payload;
                const managers = createProxiedManagersForAccount(accountNumber);
                const peerId = payload.callerId.toPeerId();
                const peer = await managers.appPeersManager.getPeer(peerId);
                const title = await getPeerTitle({ peerId: peerId, managers, plainText: true, limitSymbols: 20, useManagers: true });
                const notification = new Notification(title, {
                    body: I18n.format('Call.StatusCalling', true),
                    icon: await createNotificationImage(managers, peerId, title),
                    badge: NOTIFICATION_BADGE_PATH
                });
                notification.onclick = () => {
                    const peerId = peer.id;
                    const url = createAppURLForAccount(accountNumber, {
                        p: '' + peerId.toPeerId(),
                        call: '' + payload.callId
                    });
                    window.open(url, '_blank');
                    notification.close();
                };
                setTimeout(() => {
                    notification.close();
                }, 5000);
            },
            log: (payload) => {
                console.log('[SharedWorker]', payload);
            },
            intervalCallback: (intervalId) => {
                const callback = this.intervals.get(intervalId);
                if (callback) {
                    callback();
                }
            },
            saveEncryptionKey: (payload) => {
                EncryptionKeyStore.save(payload);
            },
            toggleLock: (isLocked) => {
                if (isLocked) {
                    PasscodeLockScreenController.lock();
                }
                else {
                    PasscodeLockScreenController.unlock();
                }
            },
            toggleCacheStorage: (enabled) => {
                CacheStorageController.temporarilyToggle(enabled);
            },
            toggleUsingPasscode: (payload) => {
                DeferredIsUsingPasscode.resolveDeferred(payload.isUsingPasscode);
                EncryptionKeyStore.save(payload.encryptionKey);
            }
            // hello: () => {
            //   this.log.error('time hello', performance.now() - perf);
            // }
        });
        this.mainBroadcastChannel = createBroadcastChannelWrapper(unversionedMainBroadcastChannelName);
        this.mainBroadcastChannel.on('reload', () => {
            appNavigationController.reload();
        });
        this.cacheStorageThreadedControls = createCacheStorageThreadedControls({ apiManagerProxy: this });
        // this.addTaskListener('socketProxy', (task) => {
        //   const socketTask = task.payload;
        //   const id = socketTask.id;
        //   //console.log('socketProxy', socketTask, id);
        //   if(socketTask.type === 'send') {
        //     const socket = this.sockets.get(id);
        //     socket.send(socketTask.payload);
        //   } else if(socketTask.type === 'close') { // will remove from map in onClose
        //     const socket = this.sockets.get(id);
        //     socket.close();
        //   } else if(socketTask.type === 'setup') {
        //     const socket = new Socket(socketTask.payload.dcId, socketTask.payload.url, socketTask.payload.logSuffix);
        //     const onOpen = () => {
        //       //console.log('socketProxy onOpen');
        //       this.postMessage({
        //         type: 'socketProxy',
        //         payload: {
        //           type: 'open',
        //           id
        //         }
        //       });
        //     };
        //     const onClose = () => {
        //       this.postMessage({
        //         type: 'socketProxy',
        //         payload: {
        //           type: 'close',
        //           id
        //         }
        //       });
        //       socket.removeEventListener('open', onOpen);
        //       socket.removeEventListener('close', onClose);
        //       socket.removeEventListener('message', onMessage);
        //       this.sockets.delete(id);
        //     };
        //     const onMessage = (buffer: ArrayBuffer) => {
        //       this.postMessage({
        //         type: 'socketProxy',
        //         payload: {
        //           type: 'message',
        //           id,
        //           payload: buffer
        //         }
        //       });
        //     };
        //     socket.addEventListener('open', onOpen);
        //     socket.addEventListener('close', onClose);
        //     socket.addEventListener('message', onMessage);
        //     this.sockets.set(id, socket);
        //   }
        // });
        rootScope.addEventListener('language_change', this.onLanguageChange);
        rootScope.addEventListener('state_cleared', () => {
            this.invalidateFolderUnreadCountCache();
            this.invalidatePeerLocalMutedCache();
            this.invalidateForumTopicCache();
            this.customEmojiDocCache?.clear();
            _iterateHistoryStorages((key, value) => {
                this.clearHistoryStorage(key, value, false);
            });
        });
        window.addEventListener('online', () => {
            rootScope.managers.networkerFactory.forceReconnectTimeout();
        });
        rootScope.addEventListener('logging_out', ({ accountNumber, migrateTo }) => {
            var _a;
            // const toClear: CacheStorageDbName[] = ['cachedFiles', 'cachedStreamChunks'];
            Promise.all([
                toggleStorages(false, true),
                Promise.race([
                    // TODO: Check here
                    telegramMeWebManager.setAuthorized(false),
                    pause(3000)
                ]),
                webPushApiManager.unsubscribe(),
                this.invokeVoid('terminate', undefined), // * terminate mtproto worker
                (_a = this.serviceWorkerRegistration) === null || _a === void 0 ? void 0 : _a.unregister().catch(noop) // * release storages
            ]).finally(() => {
                this.onLoggedOut(accountNumber, migrateTo);
            });
        });
        rootScope.addEventListener('settings_updated', ({ key, settings }) => {
            const path = splitDeepPath(key).slice(1);
            setAppSettingsSilent(...path, getDeepProperty(settings, path));
        });
        rootScope.addEventListener('toggle_using_passcode', (value) => {
            DeferredIsUsingPasscode.resolveDeferred(value);
        });
        idleController.addEventListener('change', (idle) => {
            this.updateTabStateIdle(idle);
        });
        this.updateTabStateIdle(idleController.isIdle);
        // this.sendState();
    }
    primeFolderUnreadCountCache(accountNumber, folder) {
        if(!folder || folder.id === undefined) {
            this.invalidateFolderUnreadCountCache(accountNumber);
            return;
        }
        const filterId = folder.id;
        const accountKey = accountNumber ?? '';
        const key0 = `${accountKey}:${filterId}:0`;
        const key1 = `${accountKey}:${filterId}:1`;
        this.folderUnreadCountCache?.delete(key1);
        this.inFlightFolderUnread?.delete(key0);
        this.inFlightFolderUnread?.delete(key1);
        if(
            folder.unreadPeerIds instanceof Set &&
            folder.unreadUnmutedPeerIds instanceof Set &&
            folder.unreadMentionsPeerIds instanceof Set
        ) {
            this.folderUnreadCountCache ??= new Map();
            this.folderUnreadCountCache.set(key0, {
                unreadUnmutedCount: folder.unreadUnmutedPeerIds.size,
                unreadCount: folder.unreadPeerIds.size,
                unreadMentionsCount: folder.unreadMentionsPeerIds.size
            });
            return;
        }
        this.invalidateFolderUnreadCountCache(accountNumber, filterId);
    }
    invalidateFolderUnreadCountCache(accountNumber, filterId) {
        this.folderUnreadCacheGeneration = (this.folderUnreadCacheGeneration || 0) + 1;
        const clearMap = (map) => {
            if(!map || !map.size) {
                return;
            }
            if(accountNumber === undefined) {
                map.clear();
                return;
            }
            const prefix = `${accountNumber}:`;
            if(filterId !== undefined) {
                map.delete(`${prefix}${filterId}:0`);
                map.delete(`${prefix}${filterId}:1`);
                return;
            }
            for(const key of map.keys()) {
                if(key.startsWith(prefix)) {
                    map.delete(key);
                }
            }
        };
        clearMap(this.folderUnreadCountCache);
        clearMap(this.inFlightFolderUnread);
    }
    invalidatePeerLocalMutedCache(accountNumber, peerId) {
        this.peerLocalMutedCacheGeneration = (this.peerLocalMutedCacheGeneration || 0) + 1;
        const clearMap = (map) => {
            if(!map || !map.size) {
                return;
            }
            if(accountNumber === undefined && peerId === undefined) {
                map.clear();
                return;
            }
            const accountPrefix = accountNumber === undefined ? '' : `${accountNumber}:`;
            const targetPrefix = peerId !== undefined ? `${accountPrefix}${peerId}:` : accountPrefix;
            for(const key of map.keys()) {
                if(accountNumber === undefined && peerId !== undefined) {
                    if(key.includes(`:${peerId}:`)) {
                        map.delete(key);
                    }
                }
                else if(key.startsWith(targetPrefix)) {
                    map.delete(key);
                }
            }
        };
        clearMap(this.peerLocalMutedCache);
        clearMap(this.pendingPeerLocalMuted);
    }
    invalidateForumTopicCacheByTopicKey(accountNumber, topicKey) {
        if(!topicKey) {
            this.invalidateForumTopicCache(accountNumber);
            return;
        }
        const sep = topicKey.indexOf('_');
        if(sep === -1) {
            this.invalidateForumTopicCache(accountNumber);
            return;
        }
        const peerId = topicKey.slice(0, sep);
        const topicId = topicKey.slice(sep + 1);
        this.invalidateForumTopicCache(accountNumber, peerId, topicId);
    }
    invalidateForumTopicCache(accountNumber, peerId, topicId) {
        this.forumTopicCacheGeneration = (this.forumTopicCacheGeneration || 0) + 1;
        const clearMap = (map) => {
            if(!map || !map.size) {
                return;
            }
            if(accountNumber === undefined && peerId === undefined) {
                map.clear();
                return;
            }
            const accountPrefix = accountNumber === undefined ? '' : `${accountNumber}:`;
            if(peerId !== undefined && topicId !== undefined) {
                if(accountNumber === undefined) {
                    const suffix = `:${peerId}:${topicId}`;
                    for(const key of map.keys()) {
                        if(key.endsWith(suffix)) {
                            map.delete(key);
                        }
                    }
                }
                else {
                    map.delete(`${accountPrefix}${peerId}:${topicId}`);
                }
                return;
            }
            const targetPrefix = peerId !== undefined ? `${accountPrefix}${peerId}:` : accountPrefix;
            for(const key of map.keys()) {
                if(accountNumber === undefined && peerId !== undefined) {
                    if(key.includes(`:${peerId}:`)) {
                        map.delete(key);
                    }
                }
                else if(key.startsWith(targetPrefix)) {
                    map.delete(key);
                }
            }
        };
        clearMap(this.forumTopicCache);
        clearMap(this.pendingForumTopics);
    }
    tryResolveCachedManagerCall(payload) {
        const {name, method, args, accountNumber} = payload;
        const isCurrentAccount = !accountNumber || accountNumber === getCurrentAccount();
        if(!isCurrentAccount) {
            return undefined;
        }
        const peers = this.mirrors?.peers;
        if(name === 'appPeersManager') {
            const peerId = args?.[0];
            if(peerId === undefined || peerId === null) {
                return undefined;
            }
            const isUserPeer = typeof peerId.isUser === 'function' ? peerId.isUser() : peerId > 0;
            if(method === 'isForum' || method === 'isBroadcast' || method === 'isBroadcastGroup' || method === 'isMonoforum' || method === 'isChannel' || method === 'isMegagroup' || method === 'canManageDirectMessages' || method === 'isAnyGroup') {
                if(isUserPeer) {
                    return Promise.resolve(false);
                }
            }
            else if(method === 'isBotforum' || method === 'isBot' || method === 'canManageBotforumTopics') {
                if(!isUserPeer) {
                    return Promise.resolve(false);
                }
            }
            if(peers && Object.prototype.hasOwnProperty.call(peers, peerId)) {
                const peer = peers[peerId];
                if(peer === undefined) {
                    return undefined;
                }
                switch(method) {
                    case 'getPeer':
                        return Promise.resolve(peer);
                    case 'isForum':
                        return Promise.resolve(this.isForum(peerId));
                    case 'isBotforum':
                        return Promise.resolve(this.isBotforum(peerId));
                    case 'isMonoforum':
                        return Promise.resolve(this.isMonoforum(peerId));
                    case 'isBroadcast':
                        return Promise.resolve(this.isBroadcast(peerId));
                    case 'isBroadcastGroup':
                        return Promise.resolve(this.isBroadcastGroup(peerId));
                    case 'isChannel':
                        return Promise.resolve(this.isChannel(peerId));
                    case 'isMegagroup':
                        return Promise.resolve(this.isMegagroup(peerId));
                    case 'isBot':
                        return Promise.resolve(this.isBot(peerId));
                    case 'isAnyGroup':
                        return Promise.resolve(this.isAnyGroup(peerId));
                    case 'canManageBotforumTopics':
                        return Promise.resolve(this.canManageBotforumTopics(peerId));
                    case 'canManageDirectMessages': {
                        const res = this.canManageDirectMessages(peerId);
                        return res !== undefined ? Promise.resolve(res) : undefined;
                    }
                }
            }
            return undefined;
        }
        if(name === 'appChatsManager') {
            const chatId = args?.[0];
            if(chatId === undefined || chatId === null || typeof chatId.toPeerId !== 'function') {
                return undefined;
            }
            const peerId = chatId.toPeerId(true);
            if(!peers || !Object.prototype.hasOwnProperty.call(peers, peerId)) {
                return undefined;
            }
            const chat = peers[peerId];
            if(!chat) {
                return undefined;
            }
            switch(method) {
                case 'getChat':
                    return Promise.resolve(chat);
                case 'getStarsAmount':
                    return Promise.resolve(chat._ === 'channel' ? (!chat.admin_rights && +chat.send_paid_messages_stars || undefined) : undefined);
                case 'isForum':
                    return Promise.resolve(this.isForum(peerId));
                case 'isMonoforum':
                    return Promise.resolve(this.isMonoforum(peerId));
                case 'isBroadcast':
                    return Promise.resolve(this.isBroadcast(peerId));
                case 'isBroadcastGroup':
                    return Promise.resolve(this.isBroadcastGroup(peerId));
                case 'isChannel':
                    return Promise.resolve(this.isChannel(peerId));
                case 'isMegagroup':
                    return Promise.resolve(this.isMegagroup(peerId));
            }
            return undefined;
        }
        if(name === 'appUsersManager' && method === 'getUser') {
            const userId = args?.[0];
            if(isObject(userId)) {
                return Promise.resolve(userId);
            }
            if(userId === undefined || userId === null || typeof userId.toPeerId !== 'function') {
                return undefined;
            }
            const peerId = userId.toPeerId(false);
            if(peers && Object.prototype.hasOwnProperty.call(peers, peerId) && peers[peerId] !== undefined) {
                return Promise.resolve(peers[peerId]);
            }
            return undefined;
        }
        if(name === 'appMessagesManager' && method === 'isAnonymousSending') {
            const peerId = args?.[0];
            if(peerId === undefined || peerId === null) {
                return undefined;
            }
            const isUserPeer = typeof peerId.isUser === 'function' ? peerId.isUser() : peerId > 0;
            if(isUserPeer) {
                return Promise.resolve(false);
            }
            if(peers && Object.prototype.hasOwnProperty.call(peers, peerId)) {
                return Promise.resolve(this.isAnonymousSending(peerId));
            }
            return undefined;
        }
        if(name === 'dialogsStorage') {
            if(method === 'getDialogIndex') {
                const [peerOrDialog, indexKey, topicOrSavedId] = args || [];
                if(isObject(peerOrDialog)) {
                    return Promise.resolve(getDialogIndex(peerOrDialog, indexKey));
                }
                if(topicOrSavedId !== undefined) {
                    const topic = getMirroredForumTopic(peerOrDialog, topicOrSavedId);
                    if(topic) {
                        return Promise.resolve(getDialogIndex(topic, indexKey));
                    }
                    return undefined;
                }
                const dialog = this.getDialog?.(peerOrDialog) || getMirroredDialog(peerOrDialog);
                if(dialog) {
                    return Promise.resolve(getDialogIndex(dialog, indexKey));
                }
                return undefined;
            }
            if(method === 'getPinnedOrders') {
                const folderId = args?.[0];
                const orders = this.mirrors?.state?.pinnedOrders?.[folderId];
                if(Array.isArray(orders)) {
                    return Promise.resolve(orders.slice());
                }
                return undefined;
            }
            if(method === 'canManageTopic') {
                const forumTopic = args?.[0];
                if(!forumTopic) {
                    return Promise.resolve(false);
                }
                if(forumTopic.pFlags?.my) {
                    return Promise.resolve(true);
                }
                const peerId = forumTopic.peerId;
                if(peerId === undefined || peerId === null) {
                    return undefined;
                }
                if(peers && Object.prototype.hasOwnProperty.call(peers, peerId)) {
                    if(this.isBotforum(peerId)) {
                        return Promise.resolve(true);
                    }
                    const isUserPeer = typeof peerId.isUser === 'function' ? peerId.isUser() : peerId > 0;
                    if(isUserPeer) {
                        return Promise.resolve(false);
                    }
                    const chat = peers[peerId];
                    if(!chat) {
                        return undefined;
                    }
                    return Promise.resolve(chat.admin_rights ? hasRights(chat, 'manage_topics') : false);
                }
                return undefined;
            }
        }
        if(name === 'appEmojiManager' && method === 'getCachedCustomEmojiDocuments') {
            const docIds = args?.[0];
            if(!Array.isArray(docIds)) {
                return undefined;
            }
            if(!docIds.length) {
                return Promise.resolve([]);
            }
            this.customEmojiDocCache ??= new Map();
            let allHit = true;
            const cachedDocs = new Array(docIds.length);
            for(let i = 0; i < docIds.length; ++i) {
                const key = String(docIds[i]);
                if(!this.customEmojiDocCache.has(key)) {
                    allHit = false;
                    break;
                }
                cachedDocs[i] = this.customEmojiDocCache.get(key);
            }
            if(allHit) {
                return Promise.resolve(cachedDocs);
            }
            return super.invoke('manager', payload, false).then((docs) => {
                if(Array.isArray(docs)) {
                    for(let i = 0; i < docIds.length; ++i) {
                        if(docs[i]) {
                            this.customEmojiDocCache.set(String(docIds[i]), docs[i]);
                        }
                    }
                }
                return docs;
            });
        }
        return undefined;
    }
    getPeerLocalMutedCached(payload) {
        const options = payload.args?.[0] || {};
        const peerId = options.peerId;
        if(peerId === undefined || peerId === null) {
            return super.invoke('manager', payload, false);
        }
        const accountKey = payload.accountNumber ?? '';
        const threadId = options.threadId ?? '';
        const respectType = options.respectType !== false ? 1 : 0;
        const cacheKey = `${accountKey}:${peerId}:${threadId}:${respectType}`;
        this.peerLocalMutedCache ??= new Map();
        this.pendingPeerLocalMuted ??= new Map();
        const now = Date.now();
        const cached = this.peerLocalMutedCache.get(cacheKey);
        if(cached && cached.expiresAt > now) {
            return Promise.resolve(cached.value);
        }
        const pending = this.pendingPeerLocalMuted.get(cacheKey);
        if(pending) {
            return pending;
        }
        const generation = this.peerLocalMutedCacheGeneration || 0;
        const promise = super.invoke('manager', payload, false).then((result) => {
            if((this.peerLocalMutedCacheGeneration || 0) === generation) {
                this.peerLocalMutedCache.set(cacheKey, {
                    value: result,
                    expiresAt: Date.now() + 30000
                });
            }
            return result;
        }).finally(() => {
            if(this.pendingPeerLocalMuted.get(cacheKey) === promise) {
                this.pendingPeerLocalMuted.delete(cacheKey);
            }
        });
        this.pendingPeerLocalMuted.set(cacheKey, promise);
        return promise;
    }
    getForumTopicCached(payload) {
        const peerId = payload.args?.[0];
        const topicId = payload.args?.[1];
        if(peerId === undefined || topicId === undefined) {
            return super.invoke('manager', payload, false);
        }
        const isCurrentAccount = !payload.accountNumber || payload.accountNumber === getCurrentAccount();
        if(isCurrentAccount) {
            const mirrored = getMirroredForumTopic(peerId, topicId);
            if(mirrored) {
                return Promise.resolve(mirrored);
            }
        }
        const accountKey = payload.accountNumber ?? '';
        const cacheKey = `${accountKey}:${peerId}:${topicId}`;
        this.forumTopicCache ??= new Map();
        this.pendingForumTopics ??= new Map();
        const now = Date.now();
        const cached = this.forumTopicCache.get(cacheKey);
        if(cached && cached.expiresAt > now) {
            return Promise.resolve(cached.value);
        }
        const pending = this.pendingForumTopics.get(cacheKey);
        if(pending) {
            return pending;
        }
        const generation = this.forumTopicCacheGeneration || 0;
        const promise = super.invoke('manager', payload, false).then((result) => {
            if((this.forumTopicCacheGeneration || 0) === generation) {
                this.forumTopicCache.set(cacheKey, {
                    value: result,
                    expiresAt: Date.now() + (result ? 10000 : 500)
                });
            }
            return result;
        }).finally(() => {
            if(this.pendingForumTopics.get(cacheKey) === promise) {
                this.pendingForumTopics.delete(cacheKey);
            }
        });
        this.pendingForumTopics.set(cacheKey, promise);
        return promise;
    }
    invoke(type, payload, ack, ...rest) {
        if(type === 'manager' && !ack && payload && rest.length === 0) {
            if(payload.name === 'dialogsStorage' && payload.method === 'getFolderUnreadCount') {
                return this.getFolderUnreadCountBatched(payload);
            }
            if(payload.name === 'appNotificationsManager' && payload.method === 'isPeerLocalMuted') {
                return this.getPeerLocalMutedCached(payload);
            }
            if(payload.name === 'dialogsStorage' && payload.method === 'getForumTopic') {
                return this.getForumTopicCached(payload);
            }
            const resolved = this.tryResolveCachedManagerCall(payload);
            if(resolved !== undefined) {
                return resolved;
            }
        }
        return super.invoke(type, payload, ack, ...rest);
    }
    getFolderUnreadCountBatched(payload) {
        const accountNumber = payload.accountNumber;
        const filterId = payload.args?.[0];
        const excludeCollapsed = !!payload.args?.[1];
        const accountKey = accountNumber ?? '';
        const cacheKey = `${accountKey}:${filterId}:${excludeCollapsed ? 1 : 0}`;
        this.folderUnreadCountCache ??= new Map();
        this.pendingFolderUnreadBatches ??= new Map();
        this.inFlightFolderUnread ??= new Map();
        if(this.folderUnreadCountCache.has(cacheKey)) {
            return Promise.resolve(this.folderUnreadCountCache.get(cacheKey));
        }
        const inFlight = this.inFlightFolderUnread.get(cacheKey);
        if(inFlight) {
            return inFlight;
        }
        let batch = this.pendingFolderUnreadBatches.get(accountKey);
        if(!batch) {
            batch = {
                accountNumber,
                entries: new Map(),
                scheduled: false
            };
            this.pendingFolderUnreadBatches.set(accountKey, batch);
        }
        let entry = batch.entries.get(cacheKey);
        if(!entry) {
            entry = {
                cacheKey,
                filterId,
                excludeCollapsed,
                waiters: []
            };
            batch.entries.set(cacheKey, entry);
        }
        const promise = new Promise((resolve, reject) => {
            entry.waiters.push({resolve, reject});
        });
        if(!batch.scheduled) {
            batch.scheduled = true;
            queueMicrotask(() => this.flushFolderUnreadCountBatch(accountKey));
        }
        return promise;
    }
    flushFolderUnreadCountBatch(accountKey) {
        const batch = this.pendingFolderUnreadBatches.get(accountKey);
        if(!batch) {
            return;
        }
        this.pendingFolderUnreadBatches.delete(accountKey);
        const entries = Array.from(batch.entries.values());
        if(!entries.length) {
            return;
        }
        this.inFlightFolderUnread ??= new Map();
        const generation = this.folderUnreadCacheGeneration;
        const settleEntry = (entry, result, err) => {
            if(err !== undefined) {
                for(const waiter of entry.waiters) {
                    waiter.reject(err);
                }
                return;
            }
            if(this.folderUnreadCacheGeneration === generation && result !== undefined) {
                this.folderUnreadCountCache.set(entry.cacheKey, result);
            }
            for(const waiter of entry.waiters) {
                waiter.resolve(result);
            }
        };
        if(entries.length === 1) {
            const entry = entries[0];
            const reqPromise = super.invoke('manager', {
                name: 'dialogsStorage',
                method: 'getFolderUnreadCount',
                args: [entry.filterId, entry.excludeCollapsed],
                accountNumber: batch.accountNumber
            }, false);
            this.inFlightFolderUnread.set(entry.cacheKey, reqPromise);
            reqPromise.then((result) => {
                if(this.inFlightFolderUnread.get(entry.cacheKey) === reqPromise) {
                    this.inFlightFolderUnread.delete(entry.cacheKey);
                }
                settleEntry(entry, result);
            }, (err) => {
                if(this.inFlightFolderUnread.get(entry.cacheKey) === reqPromise) {
                    this.inFlightFolderUnread.delete(entry.cacheKey);
                }
                settleEntry(entry, undefined, err);
            });
            return;
        }
        const requests = entries.map((entry) => [entry.filterId, entry.excludeCollapsed]);
        const batchPromise = super.invoke('manager', {
            name: 'dialogsStorage',
            method: 'getFoldersUnreadCounts',
            args: [requests],
            accountNumber: batch.accountNumber
        }, false);
        entries.forEach((entry, i) => {
            const entryPromise = batchPromise.then((results) => results?.[i]);
            this.inFlightFolderUnread.set(entry.cacheKey, entryPromise);
            entryPromise.catch(noop);
        });
        batchPromise.then((results) => {
            for(let i = 0; i < entries.length; ++i) {
                const entry = entries[i];
                this.inFlightFolderUnread.delete(entry.cacheKey);
                settleEntry(entry, results?.[i]);
            }
        }, () => {
            // Graceful fallback to individual calls if worker doesn't support batch method
            for(const entry of entries) {
                this.inFlightFolderUnread.delete(entry.cacheKey);
                super.invoke('manager', {
                    name: 'dialogsStorage',
                    method: 'getFolderUnreadCount',
                    args: [entry.filterId, entry.excludeCollapsed],
                    accountNumber: batch.accountNumber
                }, false).then((result) => {
                    settleEntry(entry, result);
                }, (err) => {
                    settleEntry(entry, undefined, err);
                });
            }
        });
    }
    clearHistoryStorage(historyStorageKey, value, shouldDelete) {
        const [historyStorage, setHistoryStorage] = value;
        const slicedArray = historyStorage.searchHistory || historyStorage.history;
        slicedArray.slices.splice(0, Infinity);
        const slice = slicedArray.constructSlice();
        // slice.setEnd(SliceEnd.Bottom);
        slicedArray.slices.unshift(slice);
        shouldDelete && _deleteHistoryStorage(historyStorageKey);
        setHistoryStorage({
            count: null,
            _maxId: undefined,
            maxOutId: undefined,
            replyMarkup: undefined,
            readMaxId: undefined,
            readOutboxMaxId: undefined,
            triedToReadMaxId: undefined
        });
    }
    onLoggedOut(accountNumber, migrateTo) {
        let url = new URL(location.href);
        const currentAccount = getCurrentAccount();
        if (!accountNumber) {
            url.hash = '';
            url.search = '';
        }
        else if (currentAccount > accountNumber) {
            const newAccountNumber = currentAccount - 1;
            url = createAppURLForAccount(newAccountNumber, undefined, true);
        }
        else if (currentAccount === accountNumber) {
            if (migrateTo)
                url = createAppURLForAccount(migrateTo);
            else {
                url.hash = '';
                url.search = '';
            }
        }
        if (Modes.test) {
            url.searchParams.set('test', '1');
        }
        // Make sure managers don't have any obsolete data
        this.closeMTProtoWorker(); // might be useless because of the above `this.invokeVoid('terminate', undefined)` ⬆️
        appNavigationController.reload(url);
    }
    sendEnvironment() {
        this.log('Passing environment:', ENVIRONMENT);
        this.invoke('environment', ENVIRONMENT);
        // The worker's own location.search has no ?debug=1, so DEBUG is false there
        // in production. Mirror the page's debug state so the worker records logs
        // too. Fire-and-forget; re-applied on every (re)connect.
        this.invokeVoid('setLogBufferEnabled', DEBUG);
    }
    pingServiceWorkerWithIframe() {
        if (this.pingServiceWorkerPromise) {
            return this.pingServiceWorkerPromise;
        }
        const promise = this.pingServiceWorkerPromise = deferredPromise();
        const iframe = document.createElement('iframe');
        iframe.hidden = true;
        const onFinish = () => {
            clearTimeout(timeout);
            setTimeout(() => {
                this.pingServiceWorkerPromise = undefined;
            }, 10e3);
            iframe.removeEventListener('load', onLoad);
            iframe.removeEventListener('error', onError);
            iframe.remove();
        };
        const onLoad = () => {
            onFinish();
            promise.resolve();
        };
        const onError = () => {
            onFinish();
            promise.reject();
        };
        iframe.addEventListener('load', onLoad);
        iframe.addEventListener('error', onError);
        iframe.src = 'ping/' + (Math.random() * 0xFFFFFFFF | 0) + '.nocache';
        document.body.append(iframe);
        const timeout = window.setTimeout(onError, 1500);
        return promise;
    }
    attachServiceWorker(serviceWorker) {
        if (this.lastServiceWorker === serviceWorker) {
            this.log.warn('trying to attach same service worker');
            return;
        }
        this.lastServiceWorker && this.serviceMessagePort.detachPort(this.lastServiceWorker);
        this.serviceMessagePort.attachSendPort(this.lastServiceWorker = serviceWorker);
        this.serviceMessagePort.invokeVoid('hello', undefined);
        this.serviceMessagePort.invokeVoid('environment', ENVIRONMENT);
        this.serviceMessagePort.invokeVoid('setLogBufferEnabled', DEBUG);
        DeferredIsUsingPasscode.isUsingPasscode().then((value) => {
            this.serviceMessagePort.invokeVoid('toggleUsingPasscode', { type: 'init', isUsingPasscode: value });
        });
    }
    isServiceWorkerOnline() {
        return !!this.serviceWorkerRegistration;
    }
    _registerServiceWorker() {
        // if(import.meta.env.DEV && IS_SAFARI) {
        //   return;
        // }
        navigator.serviceWorker.register(
        // * doesn't work
        // new URL('../../../sw.ts', import.meta.url),
        // '../../../sw',
        ServiceWorkerURL, { type: 'module', scope: './' }).then((registration) => {
            if (TEST_NO_STREAMING) {
                throw 1;
            }
            this.log('SW registered', registration);
            this.serviceWorkerRegistration = registration;
            const url = new URL(window.location.href);
            const FIX_KEY = 'swfix';
            const swfix = +url.searchParams.get(FIX_KEY) || 0;
            if (registration.active && !navigator.serviceWorker.controller) {
                if (swfix >= 3) {
                    throw new Error('no controller');
                }
                // ! doubtful fix for hard refresh
                return registration.unregister().then(() => {
                    url.searchParams.set(FIX_KEY, '' + (swfix + 1));
                    appNavigationController.navigateToUrl(url.toString());
                });
            }
            if (swfix) {
                url.searchParams.delete(FIX_KEY);
                history.pushState(undefined, '', url);
            }
            const sw = registration.installing || registration.waiting || registration.active;
            sw.addEventListener('statechange', (e) => {
                this.log('SW statechange', e);
            });
            const controller = navigator.serviceWorker.controller || registration.installing || registration.waiting || registration.active;
            this.attachServiceWorker(controller);
            if (import.meta.env.VITE_MTPROTO_SW) {
                this.onWorkerFirstMessage(controller);
            }
        }).catch((err) => {
            this.log.error('SW registration failed!', err);
            this.invokeVoid('serviceWorkerOnline', false);
        });
    }
    registerServiceWorker() {
        if (!('serviceWorker' in navigator))
            return;
        if (Modes.noServiceWorker) {
            navigator.serviceWorker.getRegistrations().then(regs => {
                for (const reg of regs) {
                    reg.unregister().then((success) => {
                        success &&
                            window.location.reload();
                    });
                }
            });
            return;
        }
        this.serviceMessagePort = webPushApiManager.serviceMessagePort = new ServiceMessagePort();
        // this.addMultipleEventsListeners({
        //   hello: () => {
        //     // this.serviceMessagePort.invokeVoid('port', undefined);
        //   }
        // });
        // ! I hate webpack - it won't load it by using worker.register, only navigator.serviceWorker will do it.
        const worker = navigator.serviceWorker;
        this._registerServiceWorker();
        // worker.startMessages();
        worker.addEventListener('controllerchange', () => {
            this.log.warn('controllerchange');
            const controller = worker.controller;
            this.attachServiceWorker(controller);
            controller.addEventListener('error', (e) => {
                this.log.error('controller error:', e);
            });
        });
        if (import.meta.env.VITE_MTPROTO_SW) {
            this.attachListenPort(worker);
        }
        else {
            this.serviceMessagePort.attachListenPort(worker);
            this.serviceMessagePort.addMultipleEventsListeners({
                port: (payload, source, event) => {
                    this.log.warn('got service worker port');
                    this.invokeVoid('serviceWorkerPort', undefined, undefined, [event.ports[0]]);
                },
                serviceCryptoPort: (_, __, event) => {
                    cryptoMessagePort.sendToOnePort(event.ports[0]);
                },
                hello: (payload, source) => {
                    this.log('got hello from service worker');
                    this.serviceMessagePort.resendLockTask(source);
                    this.serviceMessagePort.invokeVoid('environment', ENVIRONMENT);
                },
                share: (payload) => {
                    this.log('will try to share something');
                    this.share = payload;
                },
                clearCacheStoragesByNames: async(payload) => {
                    await this.clearCacheStoragesByNames(payload);
                }
            });
        }
        worker.addEventListener('messageerror', (e) => {
            this.log.error('SW messageerror:', e);
        });
    }
    async registerThreadedWorker({ type, createWorker: _createWorker, superMessagePort }) {
        const get = (url) => {
            return fetch(url).then((response) => response.text()).then((text) => {
                const pathnameSplitted = location.pathname.split('/');
                pathnameSplitted[pathnameSplitted.length - 1] = '';
                const pre = location.origin + pathnameSplitted.join('/');
                text = text.replace(/(import (?:.+? from )?['"])\//g, '$1' + pre);
                const blob = new Blob([text], { type: 'application/javascript' });
                return blob;
            });
        };
        const workerHandler = {
            construct(target, args) {
                return {
                    url: makeWorkerURL(args[0]).toString()
                };
            }
        };
        const originals = [
            typeof Worker !== 'undefined' && Worker,
            typeof SharedWorker !== 'undefined' && SharedWorker
        ].filter(Boolean);
        if(!originals.length) {
            return;
        }
        originals.forEach((w) => window[w.name] = new Proxy(w, workerHandler));
        const worker = _createWorker();
        originals.forEach((w) => window[w.name] = w);
        const originalUrl = worker.url;
        const createDedicatedWorker = (url) => new Worker(url, {type: 'module'});
        const createWorker = (url) => new constructor(url, {type: 'module'});
        const attachWorkerToPort = (worker) => this.attachWorkerToPort(worker, superMessagePort, type);
        // Safari silently wedges a {type:'module'} SharedWorker used for lottie sticker decoding:
        // frames never arrive, no error is thrown, and every sticker canvas stays blank (never appended).
        // Keep MTProto/crypto on the shared worker, but hand the lottie pool per-tab dedicated Workers.
        const constructor = IS_SHARED_WORKER_SUPPORTED && !(IS_SAFARI && type === 'lottie') ? SharedWorker : Worker;
        let receivedPort = false;
        superMessagePort.addEventListener('port', (payload, source, event) => {
            receivedPort = true;
            this.invokeVoid('threadedPort', type, undefined, [event.ports[0]]);
        });
        let firstWorker;
        try {
            firstWorker = createWorker(originalUrl);
        } catch(err) {
            this.log.error(type, 'shared worker init failed, falling back to dedicated Worker', err);
            firstWorker = createDedicatedWorker(originalUrl);
        }
        attachWorkerToPort(firstWorker);
        if(typeof SharedWorker !== 'undefined' && constructor === SharedWorker && firstWorker instanceof SharedWorker) {
            let fellBack = false;
            firstWorker.addEventListener('error', () => {
                if(fellBack || receivedPort) {
                    return;
                }
                fellBack = true;
                this.log.warn(type, 'SharedWorker failed to start, falling back to dedicated Worker');
                try {
                    superMessagePort.detachPort(firstWorker.port);
                } catch(_err) {}
                attachWorkerToPort(createDedicatedWorker(originalUrl));
            });
        }
        try {
            const blob = await get(originalUrl);
            const urlsPromise = await this.invoke('createProxyWorkerURLs', {originalUrl, blob, type});
            const workers = urlsPromise.slice(1).map(createWorker);
            workers.forEach(attachWorkerToPort);
            if(DEBUG) {
                console.log('Workers URLs', type, urlsPromise);
            }
        } catch(err) {
            this.log.warn(type, 'additional threaded workers setup skipped', err);
        }
    }
    async registerCryptoWorker() {
        if (Modes.noWorker) {
            // Import the registry side; it adds an `invoke` listener on the shared
            // cryptoMessagePort singleton. CryptoMessagePort.invokeCryptoNew detects
            // a same-realm listener and short-circuits directly into it, so no port
            // bridge is needed.
            await import('./crypto/crypto.worker');
            return;
        }
        await this.registerThreadedWorker({
            type: 'crypto',
            createWorker: () => {
                return new Worker(new URL('./crypto/crypto.worker.js', import.meta.url), { type: 'module' });
            },
            superMessagePort: cryptoMessagePort
        });
    }
    registerWorker() {
        if (import.meta.env.VITE_MTPROTO_SW) {
            return;
        }
        if (Modes.noWorker) {
            // Loop both ends of a MessageChannel back into the same realm so the
            // worker module's listeners run in the main thread under the same call
            // stack as the proxy. start-preview / dev only — multi-tab dedup is lost.
            const channel = new MessageChannel();
            this.attachPort(channel.port1);
            this.closeMTProtoWorker = () => channel.port1.close();
            import('./mainWorker/index.worker').then((mod) => {
                mod.connectInProcessTab(channel.port2);
            });
            return;
        }
        // Importing the worker URL keeps this entrypoint inside Vite's worker pipeline;
        // constructing a URL dynamically here would emit the source .ts file unchanged.
        const workerUrl = makeWorkerURL(MainWorkerURL);
        workerUrl.searchParams.set(THREADED_WORKER_PROTOCOL_QUERY_PARAM, THREADED_WORKER_PROTOCOL_VERSION + '');
        const attachDedicatedFallback = (failedSharedWorker) => {
            try {
                if(failedSharedWorker?.port) {
                    this.detachPort(failedSharedWorker.port);
                }
            } catch(_err) {}
            const dedicated = new Worker(workerUrl, {type: 'module'});
            this.closeMTProtoWorker = () => dedicated.terminate();
            this.onWorkerFirstMessage(dedicated);
            this.sendEnvironment();
        };
        let worker;
        if(IS_SHARED_WORKER_SUPPORTED) {
            try {
                worker = new SharedWorker(workerUrl, {type: 'module'});
                this.closeMTProtoWorker = () => worker.port.close();
                let fellBack = false;
                let gotMessage = false;
                const onFirstMessage = () => {
                    gotMessage = true;
                    worker.port.removeEventListener('message', onFirstMessage);
                };
                worker.port.addEventListener('message', onFirstMessage);
                worker.addEventListener('error', (err) => {
                    if(fellBack || gotMessage) {
                        return;
                    }
                    fellBack = true;
                    this.log.warn('MTProto SharedWorker failed on startup, falling back to dedicated Worker', err);
                    attachDedicatedFallback(worker);
                });
            } catch(err) {
                this.log.warn('MTProto SharedWorker constructor failed, falling back to dedicated Worker', err);
                worker = new Worker(workerUrl, {type: 'module'});
                this.closeMTProtoWorker = () => worker.terminate();
            }
        }
        else if (typeof Worker !== 'undefined') {
            worker = new Worker(workerUrl, {type: 'module'});
            this.closeMTProtoWorker = () => worker.terminate();
        }
        else {
            return;
        }
        this.onWorkerFirstMessage(worker);
    }
    attachWorkerToPort(worker, messagePort, type) {
        const port = worker.port || worker;
        messagePort.attachPort(port);
        worker.addEventListener('error', (err) => {
            this.log.error(type, 'worker error', err);
        });
    }
    onWorkerFirstMessage(worker) {
        this.log('set webWorker');
        // this.worker = worker;
        if (import.meta.env.VITE_MTPROTO_SW) {
            this.attachSendPort(worker);
        }
        else {
            this.attachWorkerToPort(worker, this, 'mtproto');
        }
    }
    async loadAllStates() {
        const loadedStates = await loadStateForAllAccountsOnce();
        this.dispatchUserAuth();
        const stateForThisAccount = loadedStates[getCurrentAccount()];
        this.newVersion = stateForThisAccount.newVersion;
        this.oldVersion = stateForThisAccount.oldVersion;
        this.mirrors['state'] = stateForThisAccount.state;
        setAppStateSilent(stateForThisAccount.state);
        setAppSettingsSilent(stateForThisAccount.common.settings);
        return loadedStates;
    }
    async dispatchUserAuth() {
        const accountData = await AccountController.get(getCurrentAccount());
        if (accountData.userId) {
            rootScope.dispatchEvent('user_auth', {
                dcID: accountData.dcId || 0,
                date: accountData.date || (Date.now() / 1000 | 0),
                id: accountData.userId.toPeerId(false)
            });
        }
    }
    hasTabOpenFor(accountNumber) {
        return !!this.allTabStates.find((tab) => tab.accountNumber === accountNumber);
    }
    getOpenTabsCount() {
        return this.allTabStates.length;
    }
    sendAllStates(loadedStates) {
        const promises = [];
        for (let i = 1; i <= 4; i++) {
            const state = loadedStates[i];
            const promise = this.invoke('state', Object.assign(Object.assign({}, state), { accountNumber: i }));
            promises.push(promise);
        }
        return Promise.all(promises);
    }
    invokeCrypto(method, ...args) {
        if (!import.meta.env.VITE_MTPROTO_WORKER) {
            return;
        }
        return cryptoMessagePort.invokeCrypto(method, ...args);
    }
    async toggleStorages(enabled, clearWrite) {
        var _a;
        await toggleStorages(enabled, clearWrite);
        this.invoke('toggleStorages', { enabled, clearWrite });
        (_a = this.serviceMessagePort) === null || _a === void 0 ? void 0 : _a.invokeVoid('toggleStorages', { enabled, clearWrite });
    }
    async getMirror(name) {
        const mirror = this.mirrors[name];
        return mirror;
    }
    addSharedObjectURLUpdateListener(listener) {
        this.sharedObjectURLUpdateListeners.add(listener);
        return () => this.sharedObjectURLUpdateListeners.delete(listener);
    }
    getState() {
        return this.getMirror('state');
    }
    getAllTabStates() {
        return [...this.allTabStates];
    }
    getCacheContext(media, thumbSize = THUMB_TYPE_FULL, key = getThumbKey(media)) {
        var _a;
        const context = ((_a = this.mirrors.thumbs[key]) === null || _a === void 0 ? void 0 : _a[thumbSize]) || generateEmptyThumb(thumbSize);
        if(isObjectURL(context.url)) {
            touchSharedObjectURL(context.url);
        }
        return context;
    }
    getStickerCachedThumb(docId, toneIndex) {
        const key = getStickerThumbKey(docId, toneIndex);
        const thumb = this.mirrors.stickerThumbs[key];
        if(isObjectURL(thumb?.url)) {
            touchSharedObjectURL(thumb.url);
        }
        return thumb;
    }
    async invalidateThumbURL(media, thumbSize = THUMB_TYPE_FULL, failedUrl, options = {}) {
        if(failedUrl) {
            forgetLoadedURL(failedUrl);
        }
        if(media) {
            const key = getThumbKey(media);
            const current = this.mirrors.thumbs[key]?.[thumbSize];
            if(current && (!failedUrl || current.url === failedUrl)) {
                reconcileObjectURLMirrorValue(this.mirrors.thumbs, joinDeepPath(key, thumbSize), undefined);
            }
            if(typeof rootScope.managers?.apiFileManager?.invalidateMediaURL === 'function') {
                await rootScope.managers.apiFileManager.invalidateMediaURL({
                    media,
                    thumb: thumbSize ? {type: thumbSize} : undefined,
                    expectedUrl: failedUrl,
                    ...options
                });
            }
        }
    }
    getAvailableReactions() {
        var _a;
        return (_a = this.mirrors).availableReactions || (_a.availableReactions = rootScope.managers.appReactionsManager.getAvailableReactions());
    }
    getReaction(reaction) {
        return callbackify(this.getAvailableReactions(), (availableReactions) => {
            return availableReactions.find((availableReaction) => availableReaction.reaction === reaction);
        });
    }
    getMessageFromStorage(key, mid) {
        // * use global storage instead
        if (key.endsWith('history') && isLegacyMessageId(mid)) {
            key = this.getGlobalHistoryMessagesStorage();
        }
        const cache = this.mirrors.messages[key];
        return cache === null || cache === void 0 ? void 0 : cache[mid];
    }
    getGroupsFirstMessage(message) {
        if (!(message === null || message === void 0 ? void 0 : message.grouped_id))
            return message;
        const storage = this.mirrors.groupedMessages[message.grouped_id];
        let minMid = Number.MAX_SAFE_INTEGER;
        for (const [mid, message] of storage) {
            if (message.mid < minMid) {
                minMid = message.mid;
            }
        }
        return storage.get(minMid);
    }
    getMidsByGroupedId(groupedId, sort = 'asc') {
        return getObjectKeysAndSort(this.mirrors.groupedMessages[groupedId], sort);
    }
    getMessagesByGroupedId(groupedId) {
        const mids = this.getMidsByGroupedId(groupedId, 'asc');
        const storage = this.mirrors.groupedMessages[groupedId];
        // return mids.map((mid) => this.getMessageFromStorage(storage, mid) as Message.message);
        return mids.map((mid) => storage.get(mid));
    }
    getHistoryMessagesStorage(peerId) {
        return `${peerId}_history`;
    }
    getLogsMessagesStorage(peerId) {
        return `${peerId}_logs`;
    }
    getGlobalHistoryMessagesStorage() {
        return this.getHistoryMessagesStorage(NULL_PEER_ID);
    }
    getMessageById(messageId) {
        if (isLegacyMessageId(messageId)) {
            return this.getMessageFromStorage(this.getGlobalHistoryMessagesStorage(), messageId);
        }
    }
    getMessageByPeer(peerId, messageId) {
        if (!peerId) {
            return this.getMessageById(messageId);
        }
        return (this.getMessageFromStorage(this.getHistoryMessagesStorage(peerId), messageId) ||
            this.getMessageFromStorage(this.getLogsMessagesStorage(peerId), messageId));
    }
    getPeerForAccount(peerId, accountNumber) {
        const managers = createProxiedManagersForAccount(accountNumber);
        return managers.appPeersManager.getPeer(peerId);
    }
    getPeer(peerId) {
        return this.mirrors.peers[peerId] ?? getStoredPeer(peerId);
    }
    getDialog(peerId) {
        return this.mirrors.dialogs[peerId];
    }
    getState() {
        return this.mirrors.state;
    }
    getUser(userId) {
        return this.mirrors.peers[userId.toPeerId(false)];
    }
    getChat(chatId) {
        return this.mirrors.peers[chatId.toPeerId(true)];
    }
    getCommunityFull(communityId) {
        return this.mirrors.communityFull[communityId];
    }
    getCommunityDialog(communityId) {
        return this.mirrors.communityDialogs[communityId];
    }
    getCommunityPeerLinkRequests(communityId) {
        return this.mirrors.communityPeerLinkRequests[communityId];
    }
    isChannel(peerId) {
        const peer = this.getPeer(peerId);
        return !!(peer && (peer._ === 'channel' || peer._ === 'channelForbidden'));
    }
    isMegagroup(peerId) {
        const peer = this.getPeer(peerId);
        return !!peer?.pFlags?.megagroup;
    }
    isBroadcast(peerId) {
        return this.isChannel(peerId) && !this.isMegagroup(peerId);
    }
    isBroadcastGroup(peerId) {
        const peer = this.getPeer(peerId);
        return !!peer?.pFlags?.gigagroup;
    }
    isBot(peerId) {
        const peer = this.getPeer(peerId);
        return !!(peer?._ === 'user' && peer?.pFlags?.bot);
    }
    isAnyGroup(peerId) {
        const peer = this.getPeer(peerId);
        return !!(peer && peer._ !== 'user' && peer._ !== 'community' && peer._ !== 'communityForbidden' && !this.isBroadcast(peerId));
    }
    canManageDirectMessages(peerId) {
        let chat = this.getPeer(peerId);
        if(chat?._ !== 'channel') {
            return false;
        }
        if(chat.pFlags?.monoforum && chat.linked_monoforum_id) {
            const linkedPeerId = chat.linked_monoforum_id.toPeerId(true);
            if(!Object.prototype.hasOwnProperty.call(this.mirrors?.peers || {}, linkedPeerId)) {
                return undefined;
            }
            chat = this.getPeer(linkedPeerId);
        }
        if(chat?._ !== 'channel') {
            return false;
        }
        return !!chat.admin_rights?.pFlags?.manage_direct_messages;
    }
    isAnonymousSending(peerId) {
        const isUserPeer = typeof peerId?.isUser === 'function' ? peerId.isUser() : peerId > 0;
        if(isUserPeer) {
            return false;
        }
        const chat = this.getPeer(peerId);
        if(!chat) {
            return undefined;
        }
        return chat.admin_rights?.pFlags?.anonymous;
    }
    isForum(peerId) {
        var _a;
        const peer = this.getPeer(peerId);
        return !!((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.forum);
    }
    isBotforum(peerId) {
        var _a;
        const peer = this.getPeer(peerId);
        return !!((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_view);
    }
    isMonoforum(peerId) {
        const peer = this.getPeer(peerId);
        return !!(peer?._ === 'channel' && peer?.pFlags?.monoforum);
    }
    canManageBotforumTopics(peerId) {
        var _a;
        const peer = this.getPeer(peerId);
        return !!((_a = peer === null || peer === void 0 ? void 0 : peer.pFlags) === null || _a === void 0 ? void 0 : _a.bot_forum_can_manage_topics);
    }
    isAvatarCached(peerId, size) {
        const saved = this.mirrors.avatars[peerId];
        if (size === undefined) {
            return !!saved;
        }
        return !!(saved && saved[size] && !(saved[size] instanceof Promise));
    }
    deleteMirroredAvatarEntry(peerId, size) {
        const saved = this.mirrors.avatars[peerId];
        if(saved && size in saved) {
            delete saved[size];
            if(!Object.keys(saved).length) {
                delete this.mirrors.avatars[peerId];
            }
        }
        const photoIds = this.avatarPhotoIds[peerId];
        if(photoIds && size in photoIds) {
            delete photoIds[size];
            if(!Object.keys(photoIds).length) {
                delete this.avatarPhotoIds[peerId];
            }
        }
    }
    async invalidateAvatar(peerId, size, failedUrl, options = {}) {
        if(failedUrl) {
            forgetLoadedURL(failedUrl);
        }
        const saved = this.mirrors.avatars[peerId];
        if(saved && size in saved) {
            const current = saved[size];
            if(!failedUrl || current === failedUrl || !(current instanceof Promise)) {
                this.deleteMirroredAvatarEntry(peerId, size);
            }
        }
        if(typeof rootScope.managers?.appAvatarsManager?.invalidateAvatar === 'function') {
            await rootScope.managers.appAvatarsManager.invalidateAvatar(peerId, size, failedUrl, options);
        }
    }
    loadAvatar(peerId, photo, size, accountNumber) {
        var _a;
        var _b;
        if(accountNumber && accountNumber !== getCurrentAccount()) {
            const managers = createProxiedManagersForAccount(accountNumber);
            return managers.appAvatarsManager.loadAvatar(peerId, photo, size);
        }
        const photoId = photo?.photo_id;
        let saved = (_a = (_b = this.mirrors.avatars)[peerId]) !== null && _a !== void 0 ? _a : (_b[peerId] = {});
        const cachedPhotoId = this.avatarPhotoIds[peerId]?.[size];
        if(saved[size]) {
            if(photoId !== undefined && cachedPhotoId !== undefined && cachedPhotoId !== photoId) {
                if(typeof saved[size] === 'string') {
                    forgetLoadedURL(saved[size]);
                }
                this.deleteMirroredAvatarEntry(peerId, size);
                saved = this.mirrors.avatars[peerId] || (this.mirrors.avatars[peerId] = {});
            }
            else {
                if(typeof saved[size] === 'string' && isObjectURL(saved[size])) {
                    touchSharedObjectURL(saved[size]);
                }
                return saved[size];
            }
        }
        if(photoId !== undefined) {
            const photoIds = this.avatarPhotoIds[peerId] || (this.avatarPhotoIds[peerId] = {});
            photoIds[size] = photoId;
        }
        const promise = saved[size] = rootScope.managers.appAvatarsManager.loadAvatar(peerId, photo, size);
        // Never leave a failed or empty resolution cached in the tab mirror —
        // allow immediate retry on transient failures, stale photo_id, or invalidated requests.
        // (Successful loads overwrite this entry with the URL via the 'mirror' message.)
        const cleanupIfSame = () => {
            if(this.mirrors.avatars[peerId]?.[size] === promise) {
                this.deleteMirroredAvatarEntry(peerId, size);
            }
        };
        Promise.resolve(promise).then((url) => {
            if(!url) {
                cleanupIfSame();
            }
        }, cleanupIfSame);
        return promise;
    }
    getAppConfig(overwrite) {
        if (overwrite) {
            this.appConfig = undefined;
        }
        if (!this.appConfig) {
            const promise = rootScope.managers.apiManager.getAppConfig().then((appConfig) => {
                if (this.appConfig === promise) {
                    this.appConfig = appConfig;
                }
                return appConfig;
            });
            return this.appConfig = promise;
        }
        return this.appConfig;
    }
    isPremiumFeaturesHidden() {
        return callbackify(this.isPremiumPurchaseBlocked(), (isPremiumPurchaseBlocked) => {
            return isPremiumPurchaseBlocked && !rootScope.premium;
        });
    }
    isPremiumPurchaseBlocked() {
        return callbackify(this.getAppConfig(), (appConfig) => {
            return !!appConfig.premium_purchase_blocked;
        });
    }
    async hasSomeonePremium() {
        const totalAccounts = await AccountController.getTotalAccounts();
        let hasSomeonePremium = false;
        for (let i = 1; i <= totalAccounts; i++) {
            const accountNumber = i;
            const managers = createProxiedManagersForAccount(accountNumber);
            hasSomeonePremium || (hasSomeonePremium = await managers.rootScope.getPremium());
            if (hasSomeonePremium)
                break;
        }
        return hasSomeonePremium;
    }
    updateTabState(key, value) {
        this.tabState[key] = value;
        this.invokeVoid('tabState', this.tabState);
    }
    updateTabStateIdle(idle) {
        this.updateTabState('idleStartTime', idle ? Date.now() : 0);
    }
    getTabState() {
        return this.tabState;
    }
    async setInterval(callback, ms) {
        const intervalId = await this.invoke('setInterval', ms);
        this.intervals.set(intervalId, callback);
        return intervalId;
    }
    async clearInterval(intervalId) {
        this.intervals.delete(intervalId);
        await this.invoke('clearInterval', intervalId);
    }
    createSingleManagerProxy(name) {
        const proxy = new Proxy({}, {
            get: (target, p, receiver) => {
                return (...args) => {
                    const promise = apiManagerProxy.invoke('singleManager', {
                        name,
                        method: p,
                        args
                    });
                    return promise;
                };
            }
        });
        return proxy;
    }
    lock() {
        this.invokeVoid('terminate', undefined);
        this.mainBroadcastChannel.emitVoid('reload');
        appNavigationController.reload();
    }
    async clearCacheStoragesByNames(names) {
        await this.cacheStorageThreadedControls.clearCacheStoragesByNames(names);
    }
}
const apiManagerProxy = new ApiManagerProxy();
MOUNT_CLASS_TO.apiManagerProxy = apiManagerProxy;
export default apiManagerProxy;
