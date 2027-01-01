import rootScope from '@lib/rootScope';
import webpWorkerController from '@lib/webp/webpWorkerController';
import {MOUNT_CLASS_TO} from '@config/debug';
import sessionStorage from '@lib/sessionStorage';
import {writeEncryptionKeyHandoff} from '@lib/passcode/keyHandoff';
import webPushApiManager from '@lib/webPushApiManager';
import telegramMeWebManager from '@lib/telegramMeWebManager';
import pause from '@helpers/schedulers/pause';
import opusDecodeController from '@lib/opusDecodeController';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import toggleStorages from '@helpers/toggleStorages';
import idleController from '@helpers/idleController';
import callbackify from '@helpers/callbackify';
import {forgetLoadedURL} from '@helpers/dom/loadedUrlCache';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import getProxiedManagers, {createProxiedManagersForAccount} from '@lib/getProxiedManagers';
import {setTelegramInvoker, setTelegramProxy, setTelegramRootScope} from '@/backends/telegram/transport';
import {setHistorySource, setHostProxy} from '@/host/runtime';
import {freezeInvokeResultForDev} from '@/backends/telegram/devFreeze';
import noop from '@helpers/noop';
import AccountController from '@lib/accounts/accountController';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import limitSymbols from '@helpers/string/limitSymbols';
import I18n from '@lib/langPack';
import {NOTIFICATION_BADGE_PATH} from '@config/notifications';
import {createAppURLForAccount} from '@lib/accounts/createAppURLForAccount';
import createNotificationImage from '@helpers/createNotificationImage';
import backend from '@backend';
import host, {HOST_EVENTS} from '@/host';
import EncryptionKeyStore from '@lib/passcode/keyStore';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import CacheStorageController from '@lib/files/cacheStorage';
import tabId from '@config/tabId';
import {getLockScreenPort, getNavigationPort} from '@lib/uiHostPort';
import {createBroadcastChannelWrapper} from '@lib/broadcastChannelWrapper';
import {unversionedMainBroadcastChannelName} from '@config/broadcastChannel';
import {getPlatformMultimodal, getPlatformShell} from '@/ugram/platform';
import {createCacheStorageThreadedControls} from '@lib/apiManagerProxyUtils';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import readAvailability from '@appManagers/utils/limits/readAvailability';
import readFreeze from '@appManagers/utils/limits/readFreeze';
import readLimits from '@appManagers/utils/limits/readLimits';
import {ignoreRestrictionReasons} from '@helpers/restrictions';
import {COMMON_EVENT_NAMES} from '@/host/eventNames';
import {defaultMirrorHub} from '@lib/apiManagerProxy/mirrorHub';
import {createOnMirrorTask, createProcessMirrorTaskMap, mirrorMethods} from '@lib/apiManagerProxy/mirrors';
import {cacheAndBatchingMethods} from '@lib/apiManagerProxy/cacheAndBatching';
import {workerMethods} from '@lib/apiManagerProxy/workers';

export class ApiManagerProxy extends MTProtoMessagePort {
  constructor() {
    super();
    if(!rootScope.managers) {
      rootScope.managers = getProxiedManagers();
    }
    this.closeMTProtoWorker = noop;
    this.mirrorHub = defaultMirrorHub;
    this.mirrorListeners = new Map();
    this.allTabStates = [];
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
      if(rootScope.myId && this.mirrors.peers[rootScope.myId]) {
        rootScope.managers.appUsersManager.indexMyself();
      }
    };
    this.onMirrorTask = createOnMirrorTask(this);
    this.mirrors = this.mirrorHub.mirrors;
    this.pushSingleManager = this.createSingleManagerProxy('pushSingleManager');
    this.processMirrorTaskMap = createProcessMirrorTaskMap(this);
    this.tabState = {
      accountNumber: getCurrentAccount(),
      chatPeerIds: [],
      idleStartTime: 0,
      id: tabId
    };
    this.intervals = new Map();
    this.log('constructor');
    if(!import.meta.env.VITE_MTPROTO_SW) {
      this.registerWorker();
    }
    this.registerServiceWorker();
    this.registerCryptoWorker();
    this.addMultipleEventsListeners({
      convertWebp: ({fileName, bytes}) => {
        return webpWorkerController.convert(fileName, bytes);
      },
      convertOpus: ({bytes}) => {
        return opusDecodeController.pushDecodeTask(bytes, false).then((result) => result.bytes);
      },
      event: ({name, args, accountNumber}) => {
        const isDifferentAccount = accountNumber && accountNumber !== getCurrentAccount();
        if(!COMMON_EVENT_NAMES.has(name) && isDifferentAccount) {
          return;
        }
        if(name === 'folder_unread') {
          this.primeFolderUnreadCountCache(accountNumber, args?.[0]);
        } else if(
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
          } else if(name === 'dialogs_multiupdate' || name === 'state_cleared') {
            this.invalidateForumTopicCache(accountNumber);
          }
          if(name === 'state_cleared') {
            this.invalidatePeerLocalMutedCache(accountNumber);
            this.invalidatePeerStoriesSegmentsCache(accountNumber);
            this.invalidatePeerIsContactCache(accountNumber);
            this.invalidateCachedFullPeerRpc(accountNumber);
            this.customEmojiDocCache?.clear();
          }
        } else if(name === 'peer_full_update') {
          this.invalidateCachedFullPeerRpc(accountNumber, args?.[0], {keepMirror: true});
        } else if(name === 'stories_stories' || name === 'stories_read' || name === 'peer_stories') {
          const payload = args?.[0];
          const peerId = payload?.peerId ?? (payload?.peer ? getPeerId(payload.peer) : undefined);
          this.invalidatePeerStoriesSegmentsCache(accountNumber, peerId);
        } else if(name === 'contacts_update') {
          const userId = args?.[0];
          const peerId = typeof userId?.toPeerId === 'function' ? userId.toPeerId(false) : userId;
          this.invalidatePeerIsContactCache(accountNumber, peerId);
        } else if(name === 'user_update') {
          const userId = args?.[0];
          const peerId = typeof userId?.toPeerId === 'function' ? userId.toPeerId(false) : userId;
          this.invalidatePeerIsContactCache(accountNumber, peerId);
        } else if(name === 'dialog_notify_settings') {
          const dialog = args?.[0];
          this.invalidatePeerLocalMutedCache(accountNumber, dialog?.peerId);
          this.invalidateForumTopicCache(accountNumber, dialog?.peerId);
        } else if(
          name === 'notify_settings' ||
          name === 'notify_settings_reset' ||
          name === 'notify_peer_type_settings'
        ) {
          this.invalidatePeerLocalMutedCache(accountNumber);
        } else if(name === 'dialog_topic_update' || name === 'botforum_pending_topic_created') {
          const payload = args?.[0];
          this.invalidateForumTopicCache(accountNumber, payload?.peerId);
        } else if(name === 'app_config') {
          this.appConfig = args?.[0];
          ignoreRestrictionReasons(this.appConfig?.ignore_restriction_reasons ?? []);
        } else if(name === 'config') {
          this.config = args?.[0];
        }
        // @ts-ignore
        rootScope.dispatchEventSingle(name, ...args);
        if(name === 'app_config' || name === 'config' || name === 'premium_toggle') {
          rootScope.dispatchEventSingle('session_config_update');
        }
      },
      localStorageProxy: (payload) => {
        return sessionStorage.localStorageProxy(payload.type, ...payload.args);
      },
      passcodeKeyHandoff: (payload) => {
        writeEncryptionKeyHandoff(payload);
      },
      mirror: this.onMirrorTask,
      sharedObjectURLUpdated: (update) => {
        if(update.previousUrl) {
          forgetLoadedURL(update.previousUrl);
        }
        this.sharedObjectURLUpdateListeners.forEach((listener) => listener(update));
      },
      receivedServiceMessagePort: () => {
        this.log.warn('mtproto worker received service message port');
      },
      tabsUpdated: (payload) => {
        this.allTabStates = payload;
        host.events.emit(HOST_EVENTS.NOTIFICATION_COUNT_UPDATE);
      },
      callNotification: async(payload) => {
        const {accountNumber} = payload;
        const managers = createProxiedManagersForAccount(accountNumber);
        const peerId = payload.callerId.toPeerId();
        const peer = await managers.appPeersManager.getPeer(peerId);
        const rawTitle = getPeerDisplayName(peer, {
          fallback: I18n.format('HiddenName', true)
        });
        const title = limitSymbols(rawTitle, 20, 20);
        const notification = new Notification(title, {
          body: I18n.format('Call.StatusCalling', true),
          icon: await createNotificationImage(peerId, title, backend.forAccount(accountNumber)),
          badge: NOTIFICATION_BADGE_PATH
        });
        notification.onclick = () => {
          const multimodal = getPlatformMultimodal();
          if(typeof multimodal?.focusWorkspace === 'function') {
            void Promise.resolve(multimodal.focusWorkspace('telegram', String(accountNumber))).catch(() => {});
          } else if(typeof multimodal?.switchTelegramAccount === 'function') {
            void Promise.resolve(multimodal.switchTelegramAccount(accountNumber, {switchMode: true, focus: true})).catch(() => {});
          } else {
            const peerId = peer.id;
            const url = createAppURLForAccount(accountNumber, {
              p: '' + peerId.toPeerId(),
              call: '' + payload.callId
            });
            getPlatformShell().openExternal?.(url);
          }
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
        if(callback) {
          callback();
        }
      },
      saveEncryptionKey: (payload) => {
        EncryptionKeyStore.save(payload);
      },
      toggleLock: (isLocked) => {
        const lockScreen = getLockScreenPort();
        if(isLocked) {
          lockScreen.lock();
        } else {
          lockScreen.unlock();
        }
      },
      toggleCacheStorage: (enabled) => {
        CacheStorageController.temporarilyToggle(enabled);
      },
      toggleUsingPasscode: (payload) => {
        DeferredIsUsingPasscode.resolveDeferred(payload.isUsingPasscode);
        EncryptionKeyStore.save(payload.encryptionKey);
      }
    });
    this.mainBroadcastChannel = createBroadcastChannelWrapper(unversionedMainBroadcastChannelName);
    this.mainBroadcastChannel.on('reload', () => {
      getNavigationPort().reload();
    });
    this.cacheStorageThreadedControls = createCacheStorageThreadedControls({apiManagerProxy: this});
    host.events.on(HOST_EVENTS.LANGUAGE_CHANGE, this.onLanguageChange);
    rootScope.addEventListener('state_cleared', () => {
      this.invalidateFolderUnreadCountCache();
      this.invalidatePeerLocalMutedCache();
      this.invalidateForumTopicCache();
      this.invalidatePeerStoriesSegmentsCache();
      this.invalidatePeerIsContactCache();
      this.invalidateCachedFullPeerRpc();
      this.customEmojiDocCache?.clear();
      this.appConfig = undefined;
      this.config = undefined;
      ignoreRestrictionReasons([]);
      rootScope.dispatchEventSingle('session_config_update');
      this.clearAllHistoryStorages();
    });
    window.addEventListener('online', () => {
      rootScope.managers.networkerFactory.forceReconnectTimeout();
    });
    rootScope.addEventListener('logging_out', ({accountNumber, migrateTo}) => {
      Promise.all([
        toggleStorages(false, true),
        Promise.race([
          telegramMeWebManager.setAuthorized(false),
          pause(3000)
        ]),
        webPushApiManager.unsubscribe(),
        this.invokeVoid('terminate', undefined), // * terminate mtproto worker
        this.serviceWorkerRegistration?.unregister().catch(noop) // * release storages
      ]).finally(() => {
        this.onLoggedOut(accountNumber, migrateTo);
      });
    });
    rootScope.addEventListener('toggle_using_passcode', (value) => {
      DeferredIsUsingPasscode.resolveDeferred(value);
    });
    idleController.addEventListener('change', (idle) => {
      this.updateTabStateIdle(idle);
    });
    this.updateTabStateIdle(idleController.isIdle);
  }

  invoke(type, payload, ack, ...rest) {
    if(type === 'manager' && !ack && payload && rest.length === 0) {
      const answer = this.answerFromTab(payload);
      if(answer !== undefined) {
        return answer;
      }
    }
    return super.invoke(type, payload, ack, ...rest);
  }

  answerFromTab(payload) {
    if(payload.name === 'dialogsStorage' && payload.method === 'getFolderUnreadCount') {
      return this.getFolderUnreadCountBatched(payload);
    }
    if(payload.name === 'appNotificationsManager' && payload.method === 'isPeerLocalMuted') {
      return this.getPeerLocalMutedCached(payload);
    }
    if(payload.name === 'dialogsStorage' && payload.method === 'getForumTopic') {
      return this.getForumTopicCached(payload);
    }
    return this.tryResolveCachedManagerCall(payload);
  }

  /**
   * A manager call of the backend. In development what the worker answers is frozen;
   * what the tab answers from its own mirrors stays theirs to update.
   */
  invokeForBackend(payload, ack) {
    const answer = ack ? undefined : this.answerFromTab(payload);
    if(answer !== undefined) {
      return answer;
    }
    const result = super.invoke('manager', payload, ack);
    return import.meta.env.PROD ? result : freezeInvokeResultForDev(result, ack);
  }

  getCachedAppConfigSync() {
    if(this.appConfig && typeof this.appConfig.then !== 'function') {
      return this.appConfig;
    }
    const cached = this.mirrors?.state?.appConfig;
    return cached && typeof cached === 'object' && Object.keys(cached).length ? cached : undefined;
  }

  getCachedConfigSync() {
    if(this.config && typeof this.config.then !== 'function') {
      return this.config;
    }
    const cached = this.mirrors?.state?.config;
    return cached && typeof cached === 'object' && Object.keys(cached).length ? cached : undefined;
  }

  syncMirroredSessionConfig(key) {
    if(key === 'appConfig') {
      const appConfig = this.mirrors?.state?.appConfig;
      if(appConfig && typeof appConfig === 'object' && Object.keys(appConfig).length) {
        this.appConfig = appConfig;
        ignoreRestrictionReasons(appConfig.ignore_restriction_reasons ?? []);
      }
      rootScope.dispatchEventSingle('session_config_update');
    } else if(key === 'config') {
      const config = this.mirrors?.state?.config;
      if(config && typeof config === 'object' && Object.keys(config).length) {
        this.config = config;
      }
      rootScope.dispatchEventSingle('session_config_update');
    }
  }

  getAppConfig(overwrite) {
    if(overwrite) {
      this.appConfig = undefined;
    }
    if(!this.appConfig) {
      const cachedStateAppConfig = !overwrite ? this.mirrors?.state?.appConfig : undefined;
      if(cachedStateAppConfig && typeof cachedStateAppConfig === 'object' && Object.keys(cachedStateAppConfig).length) {
        this.appConfig = cachedStateAppConfig;
        ignoreRestrictionReasons(cachedStateAppConfig.ignore_restriction_reasons ?? []);
        void rootScope.managers.apiManager.getAppConfig().then((appConfig) => {
          if(appConfig) {
            this.appConfig = appConfig;
            ignoreRestrictionReasons(appConfig.ignore_restriction_reasons ?? []);
          }
        }).catch(() => {});
        return this.appConfig;
      }
      const promise = rootScope.managers.apiManager.getAppConfig().then((appConfig) => {
        if(this.appConfig === promise) {
          this.appConfig = appConfig;
        }
        ignoreRestrictionReasons(appConfig?.ignore_restriction_reasons ?? []);
        return appConfig;
      });
      return this.appConfig = promise;
    }
    return this.appConfig;
  }

  getConfig(overwrite) {
    if(overwrite) {
      this.config = undefined;
    }
    if(!this.config) {
      const cachedStateConfig = !overwrite ? this.mirrors?.state?.config : undefined;
      if(cachedStateConfig && typeof cachedStateConfig === 'object' && Object.keys(cachedStateConfig).length) {
        return this.config = cachedStateConfig;
      }
      const promise = rootScope.managers.apiManager.getConfig().then((config) => {
        if(this.config === promise) {
          this.config = config;
        }
        return config;
      });
      return this.config = promise;
    }
    return this.config;
  }

  peekLimits({premium} = {}) {
    return readLimits(this.getCachedAppConfigSync(), this.getCachedConfigSync(), premium ?? rootScope.premium);
  }

  peekAvailability() {
    return readAvailability(this.getCachedAppConfigSync());
  }

  peekFreeze() {
    return readFreeze(this.getCachedAppConfigSync());
  }

  peekIsTrustedWebPageUrl(url) {
    const domains = this.getCachedAppConfigSync()?.whitelisted_domains;
    if(!Array.isArray(domains)) {
      return true;
    }
    try {
      return domains.includes(new URL(url).hostname);
    } catch {
      return false;
    }
  }

  peekExternalLinkAction(urlString) {
    const appConfig = this.getCachedAppConfigSync();
    if(!appConfig) {
      return undefined;
    }
    let parsed;
    try {
      parsed = new URL(urlString);
    } catch {
      return undefined;
    }
    if(appConfig.url_auth_domains?.includes(parsed.hostname)) {
      return {kind: 'url_auth'};
    }
    const autologinToken = this.getCachedConfigSync()?.autologin_token;
    if(autologinToken && appConfig.autologin_domains?.includes(parsed.hostname)) {
      parsed.searchParams.set('autologin_token', autologinToken);
      return {kind: 'autologin', url: parsed.toString()};
    }
    return undefined;
  }

  isPremiumFeaturesHidden() {
    return !this.peekAvailability().premiumPurchase && !rootScope.premium;
  }

  isPremiumPurchaseBlocked() {
    return !this.peekAvailability().premiumPurchase;
  }

  async hasSomeonePremium() {
    const totalAccounts = await AccountController.getTotalAccounts();
    let hasSomeonePremium = false;
    for(let i = 1; i <= totalAccounts; i++) {
      const accountNumber = i;
      const managers = createProxiedManagersForAccount(accountNumber);
      hasSomeonePremium || (hasSomeonePremium = await managers.rootScope.getPremium());
      if(hasSomeonePremium) {
        break;
      }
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
      get: (target, p) => {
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
    this.invokeVoid('lock', undefined);
  }

  async clearCacheStoragesByNames(names) {
    await this.cacheStorageThreadedControls.clearCacheStoragesByNames(names);
  }
}

Object.assign(
  ApiManagerProxy.prototype,
  cacheAndBatchingMethods,
  workerMethods,
  mirrorMethods
);

export function createTelegramHistorySource(proxy) {
  return {
    peekStorageKey: (peerId) => proxy.getHistoryMessagesStorage(peerId),
    peekStorages: () => proxy.mirrors.historyStorages,
    peekMessageFromStorage: (storageKey, messageId) => proxy.getMessageFromStorage(storageKey, messageId),
    peekStorageMessages: (storageKey) => storageKey ? proxy.mirrors.messages[storageKey] : undefined,
    subscribeStorages: (listener) => proxy.mirrorHub.subscribe('historyStorage', listener),
    peekDialogLists: () => proxy.mirrors.dialogLists,
    subscribeDialogLists: (listener) => proxy.mirrorHub.subscribe('dialogLists', listener),
    toggleKeySubscription: (historyKey, subscribe) =>
      rootScope.managers.appMessagesManager.toggleHistoryKeySubscription(historyKey, subscribe)
  };
}

const apiManagerProxy = new ApiManagerProxy();
setTelegramInvoker((payload, ack) => apiManagerProxy.invokeForBackend(payload, ack));
setTelegramProxy(apiManagerProxy);
setHostProxy(apiManagerProxy);
setHistorySource(createTelegramHistorySource(apiManagerProxy));
setTelegramRootScope(rootScope);
MOUNT_CLASS_TO.apiManagerProxy = apiManagerProxy;
export default apiManagerProxy;
