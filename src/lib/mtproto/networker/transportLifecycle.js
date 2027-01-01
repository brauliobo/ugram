import {TLSerialization} from '@lib/mtproto/tl_utils';
import {randomLong} from '@helpers/random';
import noop from '@helpers/noop';
import {IS_WORKER} from '@helpers/context';
import HTTP from '@lib/mtproto/transports/http';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import ctx from '@environment/ctx';
import deferredPromise from '@helpers/cancellablePromise';
import pause from '@helpers/schedulers/pause';
import {
  CHECK_CONNECTION_MAX_PERIOD,
  DRAIN_TIMEOUT,
  HTTP_POLLING_NEEDED_FOR_FILES,
  HTTP_WAIT_OPTIONS,
  TEST_HTTP_DROPPING_REQUESTS
} from '@lib/mtproto/networker/constants';

export function createTransportHandlers(networker) {
  return {
    sendPingDelayDisconnect: () => {
      if(networker.pingDelayDisconnectDeferred ||
        !networker.transport ||
        !networker.transport.connected ||
        networker.isStopped()) {
        return;
      }
      const deferred = networker.pingDelayDisconnectDeferred = deferredPromise();
      const delays = networker.delays;
      const pingMaxTime = networker.delays.pingMaxTime;
      const lastPingTime = Math.min(networker.lastPingTime ?? 0, pingMaxTime);
      const disconnectDelay = Math.round(delays.disconnectDelayMin + lastPingTime / pingMaxTime * (delays.disconnectDelayMax - delays.disconnectDelayMin));
      const timeoutTime = disconnectDelay * 1000;
      const startTime = networker.lastPingStartTime = Date.now();
      const pingId = networker.lastPingDelayDisconnectId = randomLong();
      const options = {notContentRelated: true, canCleanup: true};
      networker.wrapMtpCall('ping_delay_disconnect', {
        ping_id: pingId,
        disconnect_delay: disconnectDelay
      }, options);
      const log = networker.log.bindPrefix('sendPingDelayDisconnect');
      log.debug(`ping, timeout=${timeoutTime}, lastPingTime=${networker.lastPingTime}, msgId=${options.messageId}, pingId=${pingId}`);
      const rejectTimeout = ctx.setTimeout(deferred.reject.bind(deferred), timeoutTime);
      const onResolved = (reason) => {
        clearTimeout(rejectTimeout);
        const elapsedTime = Date.now() - startTime;
        networker.lastPingTime = elapsedTime / 1000;
        log.debug(`pong, reason='${reason}', time=${lastPingTime}, msgId=${options.messageId}`);
        if(elapsedTime > timeoutTime) {
          throw undefined;
        }
        return pause(Math.max(0, networker.delays.pingInterval - elapsedTime));
      };
      const onTimeout = () => {
        clearTimeout(rejectTimeout);
        const transport = networker.transport;
        if(networker.pingDelayDisconnectDeferred !== deferred ||
          !transport?.connection ||
          networker.isStopped()) {
          return;
        }
        log.error('catch, closing connection', networker.lastPingTime, options.messageId);
        transport.connection.close();
      };
      const onFinally = () => {
        if(networker.pingDelayDisconnectDeferred !== deferred) {
          return;
        }
        networker.pingDelayDisconnectDeferred = undefined;
        networker.sendPingDelayDisconnect();
      };
      deferred
        .then(onResolved)
        .catch(onTimeout)
        .finally(onFinally);
    },

    checkLongPoll: () => {
      if(!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
        return;
      }
      if(networker.isFileNetworker && !HTTP_POLLING_NEEDED_FOR_FILES) {
        return;
      }
      const log = networker.log.bindPrefix('checkLongPoll');
      if(networker.offline ||
        (networker.longPollPending && Date.now() < networker.longPollPending) ||
        networker.isStopped()) {
        log('no lp this time');
        return;
      }
      log('check', networker.longPollPending);
      const isClean = networker.cleanupSent();
      networker.getBaseDcId().then((baseDcId) => {
        if(isClean && (baseDcId !== networker.dcId ||
          (networker.sleepAfter && Date.now() > networker.sleepAfter))) {
          log.warn('send long-poll for DC is delayed', networker.sleepAfter);
          return;
        }
        networker.sendLongPoll();
      });
    },

    checkConnection: (event) => {
      if(!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
        return;
      }
      const log = networker.log.bindPrefix('checkConnection');
      log('check connection', event);
      networker.clearCheckConnectionTimeout();
      if(!networker.transport) {
        log.warn('no transport for checkConnection');
        return;
      }
      const serializer = new TLSerialization({mtproto: true});
      const pingId = randomLong();
      serializer.storeMethod('ping', {
        ping_id: pingId
      });
      const pingMessage = {
        msg_id: networker.timeManager.generateId(),
        seq_no: networker.generateSeqNo(true),
        body: serializer.getBytes(true)
      };
      if(networker.offline) {
        networker.setConnectionStatus(ConnectionStatus.Connecting);
      }
      networker.sendEncryptedRequest(pingMessage).then(() => {
        log('got ping');
        networker.toggleOffline(false);
      }, () => {
        log('still error, delay', networker.checkConnectionPeriod * 1000);
        networker.checkConnectionTimeout = ctx.setTimeout(() => networker.checkConnection('from failed checkConnection request'), networker.checkConnectionPeriod * 1000 | 0);
        networker.checkConnectionPeriod = Math.min(CHECK_CONNECTION_MAX_PERIOD, networker.checkConnectionPeriod * 1.5);
      });
    }
  };
}

export const transportLifecycleMethods = {
  changeTransport(transport) {
    const oldTransport = this.transport;
    if(oldTransport) {
      oldTransport.destroy();
      oldTransport.networker = undefined;
      this.clearNextReq();
      this.connectionInited = false;
      if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
        if(this.longPollInterval) {
          clearInterval(this.longPollInterval);
          this.longPollInterval = undefined;
        }
        this.clearCheckConnectionTimeout();
      }
    }
    this.log('change transport', transport, oldTransport);
    if(import.meta.env.VITE_MTPROTO_HAS_WS) {
      this.clearPingDelayDisconnect();
    }
    this.transport = transport;
    if(!transport) {
      return;
    }
    transport.networker = this;
    transport.noScheduler = true;
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      if(!import.meta.env.VITE_MTPROTO_HAS_WS || transport instanceof HTTP) {
        if(!this.isFileNetworker || HTTP_POLLING_NEEDED_FOR_FILES) {
          this.longPollInterval = ctx.setInterval(this.checkLongPoll, 10000);
          this.checkLongPoll();
        }
        this.checkConnection('changed transport');
      }
    }
    if(import.meta.env.VITE_MTPROTO_HAS_WS) {
      // * handle outcoming dead socket, server will close the connection
      if(transport.connection && transport.connected) {
        this.setConnectionStatus(ConnectionStatus.Connected);
      }
    }
    this.resend();
  },

  destroy() {
    this.log('destroy');
    this.destroyed = true;
    this.onDrain = undefined;
    if(this.onDrainTimeout) {
      clearTimeout(this.onDrainTimeout);
      this.onDrainTimeout = undefined;
    }
    this.clearNextReq();
    if(import.meta.env.VITE_MTPROTO_HAS_WS) {
      this.clearPingDelayDisconnect();
    }
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      this.clearCheckConnectionTimeout();
    }
    if(this.transport) {
      this.changeTransport();
    }
  },

  forceReconnectTimeout() {
    if(this.transport.reconnect) {
      this.transport.reconnect();
    } else {
      this.resend();
    }
  },

  forceReconnect() {
    if(this.transport.forceReconnect) {
      this.transport.forceReconnect();
    } else {
      this.checkConnection('force reconnect');
    }
  },

  clearPingDelayDisconnect() {
    const deferred = this.pingDelayDisconnectDeferred;
    this.pingDelayDisconnectDeferred = undefined;
    this.lastPingDelayDisconnectId = undefined;
    if(deferred) {
      deferred.reject();
    }
  },

  sendLongPoll() {
    if(!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      return;
    }
    const log = this.log.bindPrefix('sendLongPoll');
    if(this.sendingLongPoll) {
      log('already sending');
      return;
    }
    this.sendingLongPoll = true;
    const maxWait = 25000;
    this.longPollPending = Date.now() + maxWait;
    log('send', this.longPollPending);
    this.wrapMtpCall('http_wait', {
      max_delay: 500,
      wait_after: 150,
      max_wait: maxWait
    }, Object.assign({}, HTTP_WAIT_OPTIONS, {noResponse: true})).then(() => {
      log('success');
      this.longPollPending = undefined;
      setTimeout(this.checkLongPoll, 0);
    }, (error) => {
      log('failed', error);
    }).finally(() => {
      this.sendingLongPoll = undefined;
    });
  },

  clearCheckConnectionTimeout() {
    if(!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      return;
    }
    if(this.checkConnectionTimeout) {
      clearTimeout(this.checkConnectionTimeout);
      this.checkConnectionTimeout = undefined;
    }
  },

  toggleOffline(offline) {
    if(!import.meta.env.VITE_MTPROTO_HAS_HTTP || this.destroyed) {
      return;
    }
    if(this.offline !== offline) {
      this.offline = offline;
      this.clearCheckConnectionTimeout();
      if(offline) {
        this.clearNextReq();
        if(this.checkConnectionPeriod < 1.5) {
          this.checkConnectionPeriod = 0;
        }
        const delay = this.checkConnectionPeriod * 1000 | 0;
        this.checkConnectionRetryAt = Date.now() + delay;
        this.setConnectionStatus(ConnectionStatus.Closed, this.checkConnectionRetryAt);
        this.checkConnectionTimeout = ctx.setTimeout(() => this.checkConnection('from toggleOffline'), delay);
        this.checkConnectionPeriod = Math.min(CHECK_CONNECTION_MAX_PERIOD, (1 + this.checkConnectionPeriod) * 1.5);
        // Attach when running in the main realm (legacy main-thread MTProto OR
        // Modes.noWorker). The build-time VITE_MTPROTO_WORKER flag is unset only
        // in the legacy case; IS_WORKER covers both at runtime.
        if(!IS_WORKER) {
          document.body.addEventListener('online', this.checkConnection, false);
          document.body.addEventListener('focus', this.checkConnection, false);
        }
      } else {
        this.onTransportOpen();
        this.checkLongPoll();
        if(!IS_WORKER) {
          document.body.removeEventListener('online', this.checkConnection);
          document.body.removeEventListener('focus', this.checkConnection);
        }
      }
    } else {
      this.setConnectionStatus(offline ? ConnectionStatus.Closed : ConnectionStatus.Connected, offline ? this.checkConnectionRetryAt : undefined);
    }
  },

  handleSentEncryptedRequestHTTP(promise, message, noResponseMsgs) {
    if(!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      return;
    }
    promise.then(async(result) => {
      this.toggleOffline(false);
      await this.onTransportData(result);
      this.checkLongPoll();
      this.checkConnectionPeriod = Math.max(1.1, Math.sqrt(this.checkConnectionPeriod));
      return true;
    }, (error) => {
      this.log.error('encrypted request failed', error, message);
      this.pushResend(message.msg_id);
      this.toggleOffline(true);
      return false;
    }).then((shouldResolve) => {
      const sentMessages = this.sentMessages;
      noResponseMsgs.forEach((msgId) => {
        const sentMessage = sentMessages[msgId];
        if(sentMessage) {
          const {deferred} = sentMessage;
          delete sentMessages[msgId];
          delete this.pendingMessages[msgId];
          shouldResolve ? deferred.resolve() : deferred.reject();
        }
      });
    });
  },

  attachPromise(promise, message) {
    const canIncrement = true;
    const timeout = setTimeout(() => {
      if(this.lastResponseTime && (Date.now() - this.lastResponseTime) < this.delays.connectionTimeout) {
        return;
      }
      this.log.error('timeout', message);
      if(this.isOnline) {
        this.setConnectionStatus(ConnectionStatus.TimedOut);
      }
    }, this.delays.connectionTimeout);
    promise.catch(noop).finally(() => {
      clearTimeout(timeout);
      this.setConnectionStatus(ConnectionStatus.Connected);
      if(canIncrement) {
        --this.activeRequests;
        this.setDrainTimeout();
      }
    });
    if(canIncrement) {
      ++this.activeRequests;
      if(this.onDrainTimeout) {
        clearTimeout(this.onDrainTimeout);
        this.onDrainTimeout = undefined;
      }
    }
  },

  setDrainTimeout() {
    if(!this.activeRequests && this.onDrain && !this.onDrainTimeout) {
      this.onDrainTimeout = ctx.setTimeout(() => {
        this.onDrainTimeout = undefined;
        this.log('drain');
        this.onDrain();
      }, DRAIN_TIMEOUT);
    }
  },

  setConnectionStatus(status, retryAt, scheduleRequestIfOnline = true) {
    const isOnline = status === ConnectionStatus.Connected;
    const willChange = this.status !== status;
    this.isOnline = isOnline;
    this.status = status;
    if(willChange) {
      this.onConnectionStatus?.({
        _: 'networkerStatus',
        status,
        dcId: this.dcId,
        name: this.name,
        isFileNetworker: this.isFileNetworker,
        isFileDownload: this.isFileDownload,
        isFileUpload: this.isFileUpload,
        retryAt
      });
      if(this.isOnline && scheduleRequestIfOnline) {
        this.scheduleRequest();
      }
      if(this.transport?.connection) {
        this.clearPingDelayDisconnect();
        this.sendPingDelayDisconnect();
      }
    }
  },

  onTransportOpen() {
    this.setConnectionStatus(ConnectionStatus.Connected);
    this.cleanupSent();
    if(!TEST_HTTP_DROPPING_REQUESTS) {
      this.resend();
    }
  }
};
