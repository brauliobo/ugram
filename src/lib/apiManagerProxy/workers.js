import {mediaStore} from '@lib/files/mediaStore';
import rootScope from '@lib/rootScope';
import DEBUG from '@config/debug';
import webPushApiManager from '@lib/webPushApiManager';
import ENVIRONMENT from '@environment/index';
import loadStateForAllAccountsOnce, {loadStateForCurrentAccountOnce} from '@appManagers/utils/state/loadState';
import cryptoMessagePort from '@lib/crypto/cryptoMessagePort';
import IS_SHARED_WORKER_SUPPORTED from '@environment/sharedWorkerSupport';
import {IS_SAFARI} from '@environment/userAgent';
import toggleStorages from '@helpers/toggleStorages';
import ServiceMessagePort from '@lib/serviceWorker/serviceMessagePort';
import deferredPromise from '@helpers/cancellablePromise';
import {makeWorkerURL} from '@helpers/setWorkerProxy';
import ServiceWorkerURL from '../../../sw?worker&url';
import MainWorkerURL from '../mainWorker/index.worker.js?worker&url';
import {TEST_NO_STREAMING} from '@appManagers/constants';
import {getCurrentAccount} from '@lib/accounts/getCurrentAccount';
import AccountController from '@lib/accounts/accountController';
import {createAppURLForAccount} from '@lib/accounts/createAppURLForAccount';
import DeferredIsUsingPasscode from '@lib/passcode/deferredIsUsingPasscode';
import Modes from '@config/modes';
import {getNavigationPort} from '@lib/uiHostPort';
import {androidWorker, isAndroidHost} from '@/ugram/androidUpdate';
import {getAppBasePath} from '@helpers/appRouter';
import {
  THREADED_WORKER_PROTOCOL_QUERY_PARAM,
  THREADED_WORKER_PROTOCOL_VERSION
} from '@lib/threadedWorkerTypes';

export const workerMethods = {
  onLoggedOut(accountNumber, migrateTo) {
    let url = new URL(location.href);
    const currentAccount = getCurrentAccount();
    if(!accountNumber) {
      url = createAppURLForAccount(1);
    } else if(currentAccount > accountNumber) {
      const newAccountNumber = currentAccount - 1;
      url = createAppURLForAccount(newAccountNumber, undefined, true);
    } else if(currentAccount === accountNumber) {
      url = createAppURLForAccount(migrateTo || 1);
    }
    if(Modes.test) {
      url.searchParams.set('test', '1');
    }
    // Make sure managers don't have any obsolete data
    this.closeMTProtoWorker();
    getNavigationPort().reload(url);
  },

  sendEnvironment() {
    this.log('Passing environment:', ENVIRONMENT);
    this.invoke('environment', ENVIRONMENT);
    // The worker's own location.search has no ?debug=1, so DEBUG is false there
    // in production. Mirror the page's debug state so the worker records logs
    // too. Fire-and-forget; re-applied on every (re)connect.
    this.invokeVoid('setLogBufferEnabled', DEBUG);
  },

  pingServiceWorkerWithIframe() {
    if(this.pingServiceWorkerPromise) {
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
  },

  attachServiceWorker(serviceWorker) {
    if(this.lastServiceWorker === serviceWorker) {
      this.log.warn('trying to attach same service worker');
      return;
    }
    this.lastServiceWorker && this.serviceMessagePort.detachPort(this.lastServiceWorker);
    this.serviceMessagePort.attachSendPort(this.lastServiceWorker = serviceWorker);
    this.serviceMessagePort.invokeVoid('hello', undefined);
    this.serviceMessagePort.invokeVoid('environment', ENVIRONMENT);
    this.serviceMessagePort.invokeVoid('setLogBufferEnabled', DEBUG);
    DeferredIsUsingPasscode.isUsingPasscode().then((value) => {
      this.serviceMessagePort.invokeVoid('toggleUsingPasscode', {type: 'init', isUsingPasscode: value});
    });
  },

  isServiceWorkerOnline() {
    return !!this.serviceWorkerRegistration;
  },

  _registerServiceWorker() {
    const android = import.meta.env.APP_ASSETS && isAndroidHost();
    const workerURL = android ? new URL(getAppBasePath() + androidWorker, location.origin) :
      new URL(ServiceWorkerURL, location.href);
    if(import.meta.env.APP_ASSETS && !android) workerURL.searchParams.set('build', new URL(import.meta.url).pathname);
    navigator.serviceWorker.register(
      workerURL.href,
      {type: 'module', scope: android ? getAppBasePath() : './'}
    ).then((registration) => {
      if(!registration) {
        return;
      }
      if(TEST_NO_STREAMING) {
        throw 1;
      }
      this.log('SW registered', registration);
      this.serviceWorkerRegistration = registration;
      const url = new URL(window.location.href);
      const FIX_KEY = 'swfix';
      const swfix = +url.searchParams.get(FIX_KEY) || 0;
      if(registration.active && !navigator.serviceWorker.controller) {
        if(swfix >= 3) {
          throw new Error('no controller');
        }
        // ! doubtful fix for hard refresh
        return registration.unregister().then(() => {
          url.searchParams.set(FIX_KEY, '' + (swfix + 1));
          getNavigationPort().navigateToUrl(url.toString());
        });
      }
      if(swfix) {
        url.searchParams.delete(FIX_KEY);
        history.pushState(undefined, '', url);
      }
      const sw = registration.installing || registration.waiting || registration.active;
      sw.addEventListener('statechange', (e) => {
        this.log('SW statechange', e);
      });
      const controller = navigator.serviceWorker.controller || registration.installing || registration.waiting || registration.active;
      this.attachServiceWorker(controller);
      if(import.meta.env.VITE_MTPROTO_SW) {
        this.onWorkerFirstMessage(controller);
      }
    }).catch((err) => {
      this.log.error('SW registration failed!', err);
      this.invokeVoid('serviceWorkerOnline', false);
    });
  },

  registerServiceWorker() {
    if(!('serviceWorker' in navigator)) {
      this.invokeVoid('serviceWorkerOnline', false);
      return;
    }
    if(Modes.noServiceWorker) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        for(const reg of regs) {
          reg.unregister().then((success) => {
            success && window.location.reload();
          });
        }
      });
      return;
    }
    this.serviceMessagePort = webPushApiManager.serviceMessagePort = new ServiceMessagePort();
    const worker = navigator.serviceWorker;
    this._registerServiceWorker();
    worker.addEventListener('controllerchange', () => {
      this.log.warn('controllerchange');
      const controller = worker.controller;
      this.attachServiceWorker(controller);
      controller.addEventListener('error', (e) => {
        this.log.error('controller error:', e);
      });
    });
    if(import.meta.env.VITE_MTPROTO_SW) {
      this.attachListenPort(worker);
    } else {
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
        mediaStore,
        clearCacheStoragesByNames: async(payload) => {
          await this.clearCacheStoragesByNames(payload);
        }
      });
    }
    worker.addEventListener('messageerror', (e) => {
      this.log.error('SW messageerror:', e);
    });
  },

  async registerThreadedWorker({type, createWorker: _createWorker, superMessagePort}) {
    const get = (url) => {
      return fetch(url).then((response) => {
        if(!response.ok) {
          throw new Error(`Failed to fetch worker script (${response.status}): ${url}`);
        }
        return response.text();
      }).then((text) => {
        const pre = location.origin + getAppBasePath();
        text = text.replace(/(import (?:.+? from )?['"])\//g, '$1' + pre);
        const blob = new Blob([text], {type: 'application/javascript'});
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
  },

  async registerCryptoWorker() {
    if(Modes.noWorker) {
      // Import the registry side; it adds an `invoke` listener on the shared
      // cryptoMessagePort singleton. CryptoMessagePort.invokeCryptoNew detects
      // a same-realm listener and short-circuits directly into it, so no port
      // bridge is needed.
      await import('@lib/crypto/crypto.worker');
      return;
    }
    await this.registerThreadedWorker({
      type: 'crypto',
      createWorker: () => {
        return new Worker(new URL('../crypto/crypto.worker.js', import.meta.url), {type: 'module'});
      },
      superMessagePort: cryptoMessagePort
    });
  },

  registerWorker() {
    if(import.meta.env.VITE_MTPROTO_SW) {
      return;
    }
    if(Modes.noWorker) {
      // Loop both ends of a MessageChannel back into the same realm so the
      // worker module's listeners run in the main thread under the same call
      // stack as the proxy. start-preview / dev only — multi-tab dedup is lost.
      const channel = new MessageChannel();
      this.attachPort(channel.port1);
      this.closeMTProtoWorker = () => channel.port1.close();
      import('@lib/mainWorker/index.worker').then((mod) => {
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
    } else if(typeof Worker !== 'undefined') {
      worker = new Worker(workerUrl, {type: 'module'});
      this.closeMTProtoWorker = () => worker.terminate();
    } else {
      return;
    }
    this.onWorkerFirstMessage(worker);
  },

  attachWorkerToPort(worker, messagePort, type) {
    const port = worker.port || worker;
    messagePort.attachPort(port);
    worker.addEventListener('error', (err) => {
      this.log.error(type, 'worker error', err);
    });
  },

  onWorkerFirstMessage(worker) {
    this.log('set webWorker');
    if(import.meta.env.VITE_MTPROTO_SW) {
      this.attachSendPort(worker);
    } else {
      this.attachWorkerToPort(worker, this, 'mtproto');
    }
  },

  applyLoadedAccountState(stateForThisAccount) {
    this.dispatchUserAuth();
    this.newVersion = stateForThisAccount.newVersion;
    this.oldVersion = stateForThisAccount.oldVersion;
    this.applyStateSnapshot(stateForThisAccount.state);
    this.mirrors.commonSettings = stateForThisAccount.common.settings;
    this.emitMirror('commonSettings', {value: stateForThisAccount.common.settings});
  },

  getColdStartTargets() {
    return {
      peersStore: {
        getPeer: (peerId) => this.getPeer(peerId),
        reconcilePeers: (peers) => this.reconcilePeers(peers)
      },
      dialogsStore: {
        getDialog: (peerId) => this.getDialog(peerId),
        reconcileDialogs: (dialogs) => this.reconcileDialogs(dialogs)
      }
    };
  },

  async loadCurrentAccountState() {
    const {accountNumber, stateResult} = await loadStateForCurrentAccountOnce({
      coldStartTargets: this.getColdStartTargets()
    });
    this.applyLoadedAccountState(stateResult);
    return {accountNumber, stateResult};
  },

  async loadAllStates() {
    const loadedStates = await loadStateForAllAccountsOnce({
      coldStartTargets: this.getColdStartTargets()
    });
    this.applyLoadedAccountState(loadedStates[getCurrentAccount()]);
    return loadedStates;
  },

  async dispatchUserAuth() {
    const accountData = await AccountController.get(getCurrentAccount());
    if(accountData.userId) {
      rootScope.dispatchEvent('user_auth', {
        dcID: accountData.dcId || 0,
        date: accountData.date || (Date.now() / 1000 | 0),
        id: accountData.userId.toPeerId(false)
      });
    }
  },

  hasTabOpenFor(accountNumber) {
    return !!this.allTabStates.find((tab) => tab.accountNumber === accountNumber);
  },

  getOpenTabsCount() {
    return this.allTabStates.length;
  },

  sendAccountState(accountNumber, state) {
    const account = this.forAccount(accountNumber);
    if(account !== this) {
      account.applyStateSnapshot(state.state);
      if(state.userId) account.scope.dispatchEventSingle('user_auth', {id: state.userId});
    }
    const sent = this.invoke('state', Object.assign({}, state, {accountNumber}));
    if(account === this || state.userId) void this.syncPremium(account.scope);
    return sent;
  },

  async syncPremium(scope) {
    const isPremium = await scope.managers.rootScope.getPremium();
    if(isPremium !== scope.premium) {
      scope.dispatchEventSingle('premium_toggle_private', {isNew: false, isPremium});
    }
  },

  sendAllStates(loadedStates, skipAccountNumber) {
    const promises = [];
    for(let i = 1; i <= 4; i++) {
      if(i === skipAccountNumber) {
        continue;
      }
      const state = loadedStates[i];
      if(!state) {
        continue;
      }
      promises.push(this.sendAccountState(i, state));
    }
    return Promise.all(promises);
  },

  invokeCrypto(method, ...args) {
    if(!import.meta.env.VITE_MTPROTO_WORKER) {
      return;
    }
    return cryptoMessagePort.invokeCrypto(method, ...args);
  },

  async toggleStorages(enabled, clearWrite) {
    await toggleStorages(enabled, clearWrite);
    this.invoke('toggleStorages', {enabled, clearWrite});
    this.serviceMessagePort?.invokeVoid('toggleStorages', {enabled, clearWrite});
  }
};
