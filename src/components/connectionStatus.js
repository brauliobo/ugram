import App from '@config/app';
import DEBUG from '@config/debug';
import {i18n} from '@lib/langPack';
import {logger} from '@lib/logger';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import singleInstance from '@lib/singleInstance';
import localHistorySyncer, {DEFAULT_BOOT_DELAY_MS} from '@/ugram/storage/localHistorySyncer';
import backend, {BACKEND_EVENTS} from '@backend';

const NO_STATUS = false;
const TEST_DBLCLICK = false;
const HAVE_RECONNECT_BUTTON = false;

export function normalizeOutboxStatus(payload) {
  if(!payload || typeof payload !== 'object') {
    return {pending: 0, failed: 0};
  }
  if(Array.isArray(payload.items)) {
    let pending = 0;
    let failed = 0;
    for(const item of payload.items) {
      if(item?.status === 'failed') {
        failed += 1;
      } else {
        pending += 1;
      }
    }
    return {pending, failed};
  }
  const failed = Math.max(0, Number(payload.failed ?? payload.failedCount ?? 0) || 0);
  const rawPending = payload.pending ?? payload.pendingCount;
  const total = Math.max(0, Number(payload.count ?? payload.total ?? 0) || 0);
  const pending = rawPending !== undefined
    ? Math.max(0, Number(rawPending) || 0)
    : Math.max(0, total - failed);
  return {pending, failed};
}

class ConnectionStatusComponent {
  constructor() {
    this.hadConnect = false;
    this.connecting = false;
    this.timedOut = false;
    this.updating = false;
    this.connectionOffline = false;
    this.browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    this.outboxPending = 0;
    this.outboxFailed = 0;
    this.bootSyncScheduled = false;
    this.statusBar = null;
    this.syncer = localHistorySyncer;

    this.onBrowserOffline = () => {
      this.browserOffline = true;
      this.connecting = true;
      this.syncer?.setOnline?.(false);
      this.renderStatusBar();
      this.setState();
    };

    this.onBrowserOnline = () => {
      this.browserOffline = false;
      this.renderStatusBar();
      this.setConnectionStatus();
    };

    this.onOutboxUpdated = (payload) => {
      const {pending, failed} = normalizeOutboxStatus(payload);
      this.outboxPending = pending;
      this.outboxFailed = failed;
      this.renderStatusBar();
    };

    this.onConnectionStatusChange = () => {
      this.setConnectionStatus();
    };

    this.onStateSynchronizing = () => {
      this.updating = true;
      DEBUG && this.log('updating', this.updating);
      this.setState();
    };

    this.onStateSynchronized = () => {
      DEBUG && this.log('state_synchronized');
      this.updating = false;
      DEBUG && this.log('updating', this.updating);
      this.scheduleBootHistorySync();
      this.setState();
    };

    this.setConnectionStatus = (overrideStatus) => {
      Promise.all([
        backend.session.getPrimaryEndpointId(),
        backend.session.getConnectionStatus()
      ]).then(([baseDcId, connectionStatus]) => {
        if(!baseDcId) {
          baseDcId = App.baseDcId;
        }
        if(this.setFirstConnectionTimeout) {
          clearTimeout(this.setFirstConnectionTimeout);
          this.setFirstConnectionTimeout = 0;
        }
        const status = connectionStatus?.['NET-' + baseDcId];
        const effectiveStatus = overrideStatus !== null && overrideStatus !== undefined
          ? overrideStatus
          : status?.status;
        const online = !this.browserOffline && Boolean(status) && effectiveStatus === ConnectionStatus.Connected;
        if(this.connecting && online) {
          backend.session.syncUpdates();
        }
        if(online && !this.hadConnect) {
          this.hadConnect = true;
          this.scheduleBootHistorySync();
        }
        this.timedOut = Boolean(status) && effectiveStatus === ConnectionStatus.TimedOut;
        this.connectionOffline = !online && (
          effectiveStatus === ConnectionStatus.Closed ||
          effectiveStatus === ConnectionStatus.TimedOut ||
          this.hadConnect
        );
        this.connecting = !online;
        this.retryAt = status && status.retryAt;
        this.syncer?.setOnline?.(online);
        DEBUG && this.log('connecting', this.connecting);
        this.renderStatusBar();
        this.setState();
      });
    };

    this.wrapSetStatusText = (...args) => {
      return () => {
        return this.inputSearch?.setPlaceholder?.(...args);
      };
    };

    this.setState = () => {
      if(singleInstance.deactivatedReason) {
        return;
      }
      let setText;
      if(this.connecting) {
        if(this.timedOut) {
          setText = this.wrapSetStatusText('Updating');
        } else if(this.hadConnect) {
          if(this.retryAt !== undefined) {
            const timerSpan = document.createElement('span');
            const retryAt = this.retryAt;
            const setTime = () => {
              const now = Date.now();
              timerSpan.innerText = '' + Math.max(0, Math.round((retryAt - now) / 1000));
              if(now > retryAt) {
                clearInterval(interval);
              }
            };
            const interval = setInterval(setTime, 1e3);
            setTime();
            if(HAVE_RECONNECT_BUTTON) {
              const a = this.getA('ConnectionStatus.Reconnect', () => backend.session.forceReconnect());
              setText = this.wrapSetStatusText('ConnectionStatus.ReconnectIn', [timerSpan, a]);
            } else {
              setText = this.wrapSetStatusText('ConnectionStatus.ReconnectInPlain', [timerSpan]);
            }
          } else {
            setText = this.wrapSetStatusText('ConnectionStatus.Reconnecting');
          }
        } else {
          setText = this.wrapSetStatusText('ConnectionStatus.Waiting');
        }
      } else if(this.updating) {
        setText = this.wrapSetStatusText('Updating');
      } else {
        setText = this.wrapSetStatusText('Search');
      }
      DEBUG && this.log('setState', this.connecting || this.updating);
      if(this.rAF) {
        window.cancelAnimationFrame(this.rAF);
      }
      this.rAF = window.requestAnimationFrame(() => {
        this.rAF = 0;
        if(this.setStateTimeout) {
          clearTimeout(this.setStateTimeout);
        }
        const wasVisible = this.inputSearch?.isLoading?.();
        const cb = () => {
          if(NO_STATUS) {
            return;
          }
          setText();
          const isConnecting = this.connecting || this.updating;
          this.inputSearch?.toggleLoading?.(isConnecting);
          this.setStateTimeout = 0;
          DEBUG && this.log('setState: isShown:', isConnecting);
        };
        if(wasVisible) {
          cb();
        } else {
          this.setStateTimeout = window.setTimeout(cb, ConnectionStatusComponent.CHANGE_STATE_DELAY);
        }
      });
    };
  }

  isOffline() {
    return this.browserOffline || this.connectionOffline;
  }

  scheduleBootHistorySync() {
    if(this.bootSyncScheduled || this.isOffline()) {
      return;
    }
    this.bootSyncScheduled = true;
    this.syncer?.setOnline?.(true);
    this.syncer?.start?.({
      delayMs: DEFAULT_BOOT_DELAY_MS
    });
  }

  createPill(modifierClass, langKey, args) {
    const pill = document.createElement('span');
    pill.className = modifierClass
      ? `ds-chip ugram-offline-status-pill ${modifierClass}`
      : 'ds-chip ugram-offline-status-pill';
    const dot = document.createElement('span');
    dot.className = 'ugram-offline-status-dot';
    dot.setAttribute('aria-hidden', 'true');
    const label = i18n(langKey, args);
    pill.append(dot, label);
    return pill;
  }

  renderStatusBar() {
    if(!this.statusBar) {
      return;
    }
    const offline = this.isOffline();
    const pending = this.outboxPending;
    const failed = this.outboxFailed;
    const hasContent = offline || pending > 0 || failed > 0;
    this.statusBar.classList.toggle('is-hidden', !hasContent);
    this.statusBar.hidden = !hasContent;
    if(!hasContent) {
      this.statusBar.replaceChildren();
      return;
    }
    const pills = [];
    if(offline) {
      const offlinePill = this.createPill('', 'Ugram.Offline.UsingLocalHistory');
      offlinePill.dataset.testid = 'ugram-offline-banner';
      pills.push(offlinePill);
    }
    if(pending > 0) {
      const pendingPill = this.createPill('is-outbox', 'Ugram.Offline.WaitingToSend', [pending]);
      pendingPill.dataset.testid = 'ugram-outbox-pending-badge';
      pendingPill.dataset.count = String(pending);
      pills.push(pendingPill);
    }
    if(failed > 0) {
      const failedPill = this.createPill('is-failed', 'Ugram.Offline.FailedToSend', [failed]);
      failedPill.dataset.testid = 'ugram-outbox-failed-badge';
      failedPill.dataset.count = String(failed);
      pills.push(failedPill);
    }
    this.statusBar.replaceChildren(...pills);
  }

  construct(chatsContainer, inputSearch, options = {}) {
    this.chatsContainer = chatsContainer;
    this.inputSearch = inputSearch;
    if(options.syncer) {
      this.syncer = options.syncer;
    }
    this.log = logger('CS', undefined, undefined);
    this.inputSearch?.setPlaceholder?.('Search');

    if(chatsContainer && typeof chatsContainer.prepend === 'function') {
      const bar = document.createElement('div');
      bar.className = 'ugram-offline-status-bar is-hidden';
      bar.hidden = true;
      bar.setAttribute('role', 'status');
      bar.setAttribute('aria-live', 'polite');
      bar.dataset.testid = 'ugram-offline-status-bar';
      chatsContainer.prepend(bar);
      this.statusBar = bar;
    }

    backend.events.addEventListener(BACKEND_EVENTS.CONNECTION_STATUS_CHANGE, this.onConnectionStatusChange);
    backend.events.addEventListener(BACKEND_EVENTS.STATE_SYNCHRONIZING, this.onStateSynchronizing);
    backend.events.addEventListener(BACKEND_EVENTS.STATE_SYNCHRONIZED, this.onStateSynchronized);
    backend.events.addEventListener(BACKEND_EVENTS.OUTBOX_UPDATED, this.onOutboxUpdated);

    if(typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('offline', this.onBrowserOffline);
      window.addEventListener('online', this.onBrowserOnline);
    }

    if(this.browserOffline) {
      this.connecting = true;
      this.syncer?.setOnline?.(false);
    }
    this.renderStatusBar();

    this.setFirstConnectionTimeout = window.setTimeout(
      this.setConnectionStatus,
      ConnectionStatusComponent.INITIAL_DELAY
    );

    if(TEST_DBLCLICK) {
      let bool = true;
      document.addEventListener('dblclick', () => {
        this.setConnectionStatus(bool ? (
          bool = false,
          ConnectionStatus.Closed
        ) : (
          bool = true,
          this.updating = false,
          ConnectionStatus.Connected
        ));
      });
    }
  }

  destroy() {
    if(this.setFirstConnectionTimeout) {
      clearTimeout(this.setFirstConnectionTimeout);
      this.setFirstConnectionTimeout = 0;
    }
    if(this.setStateTimeout) {
      clearTimeout(this.setStateTimeout);
      this.setStateTimeout = 0;
    }
    if(this.rAF) {
      window.cancelAnimationFrame(this.rAF);
      this.rAF = 0;
    }
    backend.events.removeEventListener(BACKEND_EVENTS.CONNECTION_STATUS_CHANGE, this.onConnectionStatusChange);
    backend.events.removeEventListener(BACKEND_EVENTS.STATE_SYNCHRONIZING, this.onStateSynchronizing);
    backend.events.removeEventListener(BACKEND_EVENTS.STATE_SYNCHRONIZED, this.onStateSynchronized);
    backend.events.removeEventListener(BACKEND_EVENTS.OUTBOX_UPDATED, this.onOutboxUpdated);
    if(typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('offline', this.onBrowserOffline);
      window.removeEventListener('online', this.onBrowserOnline);
    }
    this.statusBar?.remove();
    this.statusBar = null;
  }

  getA(langPackKey, callback) {
    const a = document.createElement('a');
    a.classList.add('force-reconnect');
    a.append(i18n(langPackKey));
    attachClickEvent(a, (e) => {
      cancelEvent(e);
      callback();
    });
    return a;
  }
}

ConnectionStatusComponent.CHANGE_STATE_DELAY = 400;
ConnectionStatusComponent.INITIAL_DELAY = 2000;
ConnectionStatusComponent.ANIMATION_DURATION = 250;
export default ConnectionStatusComponent;
