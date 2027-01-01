/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import {gzipPacked, TLSerialization} from '@lib/mtproto/tl_utils';
import Schema from '@lib/mtproto/schema';
import {logger, LogTypes} from '@lib/logger';
import {randomBytes} from '@helpers/random';
import Modes from '@config/modes';
import HTTP from '@lib/mtproto/transports/http';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import ctx from '@environment/ctx';
import isObject from '@helpers/object/isObject';
import forEachReverse from '@helpers/array/forEachReverse';
import sortLongsArray from '@helpers/long/sortLongsArray';
import deferredPromise from '@helpers/cancellablePromise';
import {bigIntFromBytes} from '@helpers/bigInt/bigIntConversion';
import safeAssign from '@helpers/object/safeAssign';
import gzipCompress from '@helpers/gzipCompress';
import {
  HTTP_WAIT_OPTIONS,
  NETWORKER_DELAYS,
  RESEND_OPTIONS
} from '@lib/mtproto/networker/constants';
import {createTransportHandlers, transportLifecycleMethods} from '@lib/mtproto/networker/transportLifecycle';
import {cryptoMethods} from '@lib/mtproto/networker/crypto';
import {messageProcessorMethods} from '@lib/mtproto/networker/messageProcessor';

let invokeAfterMsgConstructor;
let networkerTempId = 0;

export default class MTPNetworker {
  constructor(options) {
    this.lastServerMessages = new Set();
    this.sentMessages = {};
    this.pendingMessages = {};
    this.pendingAcks = [];
    this.pendingResendReq = [];
    this.sentResendReq = new Map(); // * server answer message id -> msg_resend_req message
    this.nextReq = 0;
    this.checkConnectionPeriod = 0;
    this.offline = false;
    this.isOnline = false;
    this.status = ConnectionStatus.Closed;
    this.lastResponseTime = 0;
    this.debug = Modes.debug;
    this.activeRequests = 0;
    Object.assign(this, createTransportHandlers(this));
    safeAssign(this, options);
    this.usingPfs = this.permAuthKey !== this.authKey;
    this.isFileNetworker = this.isFileUpload || this.isFileDownload;
    this.delays = this.isFileNetworker ? NETWORKER_DELAYS.file : NETWORKER_DELAYS.client;
    const suffix = this.isFileUpload ? '-U' : this.isFileDownload ? '-D' : '';
    this.name = 'NET-' + this.dcId + suffix;
    this.log = (this.createLogger ?? logger)(this.name + (suffix ? '' : '-C') + '-' + networkerTempId++, LogTypes.Log | LogTypes.Error | LogTypes.Warn | (this.debug ? LogTypes.Debug : 0));
    this.log('constructor');
    this.updateSession();
  }

  updateSession() {
    this.log('update session');
    this.seqNo = 0;
    this.prevSessionId = this.sessionId;
    this.sessionId = randomBytes(8);
  }

  updateSentMessage(sentMessageId) {
    const log = this.log.bindPrefix('updateSentMessage');
    const sentMessage = this.sentMessages[sentMessageId];
    if(!sentMessage) {
      log.error('no sentMessage', sentMessageId);
      return false;
    }
    log('updating', sentMessageId);
    delete this.sentMessages[sentMessageId];
    if(sentMessage.container) {
      let deleted = false;
      forEachReverse(sentMessage.inner, (innerSentMessageId, idx) => {
        const innerSentMessage = this.updateSentMessage(innerSentMessageId);
        if(!innerSentMessage) {
          sentMessage.inner.splice(idx, 1);
          deleted = true;
        } else {
          sentMessage.inner[idx] = innerSentMessage.msg_id;
        }
      });
      if(deleted && !sentMessage.inner.length) {
        log('deleted container', sentMessageId);
        return;
      }
    }
    sentMessage.msg_id = this.timeManager.generateId();
    sentMessage.seq_no = this.generateSeqNo(sentMessage.notContentRelated);
    log('old and new', sentMessageId, sentMessage.msg_id);
    this.sentMessages[sentMessage.msg_id] = sentMessage;
    return sentMessage;
  }

  generateSeqNo(notContentRelated) {
    let seqNo = this.seqNo * 2;
    if(!notContentRelated) {
      seqNo++;
      this.seqNo++;
    }
    return seqNo;
  }

  wrapMtpCall(method, params, options) {
    const serializer = new TLSerialization({mtproto: true});
    serializer.storeMethod(method, params);
    const messageId = this.timeManager.generateId();
    const seqNo = this.generateSeqNo();
    const message = {
      msg_id: messageId,
      seq_no: seqNo,
      body: serializer.getBytes(true),
      humanReadable: method
    };
    if(Modes.debug) {
      this.log('MT call', method, params, messageId, seqNo);
    }
    return this.pushMessage(message, options);
  }

  wrapMtpMessage(object, options) {
    const serializer = new TLSerialization({mtproto: true});
    serializer.storeObject(object, 'Object');
    const messageId = this.timeManager.generateId();
    const seqNo = this.generateSeqNo(options.notContentRelated);
    const message = {
      msg_id: messageId,
      seq_no: seqNo,
      body: serializer.getBytes(true),
      humanReadable: object._
    };
    if(Modes.debug) {
      this.log('MT message', object, messageId, seqNo);
    }
    return this.pushMessage(message, options);
  }

  storeApiCall(serializer, method, params, options, log) {
    if(options.afterMessageId) {
      if(invokeAfterMsgConstructor === undefined) {
        const m = Schema.API.methods.find((m) => m.method === 'invokeAfterMsg');
        invokeAfterMsgConstructor = m ? +m.id : 0;
      }
      if(invokeAfterMsgConstructor) {
        log('store invokeAfterMsg');
        serializer.storeInt(invokeAfterMsgConstructor, 'invokeAfterMsg');
        serializer.storeLong(options.afterMessageId, 'msg_id');
      } else {
        log.error('no invokeAfterMsg');
      }
    }
    options.resultType = serializer.storeMethod(method, params);
  }

  wrapApiCall(method, params = {}, options = {}) {
    if(this.usingPfs && !this.authKey.wrappedBinding) {
      const promise = this.authKey.wrapBindPromise ??= this.wrapBindAuthKeyCall(this.authKey.expiresAt);
      return promise.then(() => {
        return this.wrapApiCall(method, params, options);
      });
    }
    const log = this.log.bindPrefix('wrapApiCall');
    const serializer = new TLSerialization(options);
    if(!this.connectionInited) { // this will call once for each new session
      log('adding invokeWithLayer');
      serializer.storeMethod('invokeWithLayer', {
        layer: Schema.layer,
        query: (serializer) => {
          const initConnectionParams = this.getInitConnectionParams();
          serializer.storeMethod('initConnection', {
            api_id: initConnectionParams.id,
            device_model: initConnectionParams.deviceModel,
            system_version: initConnectionParams.systemVersion,
            app_version: initConnectionParams.version,
            system_lang_code: initConnectionParams.systemLangCode,
            lang_pack: initConnectionParams.langPack,
            lang_code: initConnectionParams.langCode,
            query: (serializer) => {
              this.storeApiCall(serializer, method, params, options, log);
            }
          });
        }
      });
    } else {
      this.storeApiCall(serializer, method, params, options, log);
    }
    const messageId = options.msg_id ?? this.timeManager.generateId();
    const seqNo = this.generateSeqNo();
    let body = serializer.getBytes(true);
    if(options.gzipCompress) {
      const packed = gzipCompress(body);
      const wrapper = new TLSerialization({startMaxLength: (packed.length + 67) & ~3});
      wrapper.storeInt(gzipPacked, 'gzip_packed[id]');
      wrapper.storeBytes(packed, 'gzip_packed[packed_data]');
      body = wrapper.getBytes(true);
    }
    const message = {
      msg_id: messageId,
      seq_no: seqNo,
      body,
      isAPI: true,
      humanReadable: method
    };
    log('call', method, messageId, seqNo);
    return this.pushMessage(message, options);
  }

  async wrapBindAuthKeyCall(expiresAt) {
    this.log('will bind temp auth key', expiresAt);
    const permAuthKeyIdLong = bigIntFromBytes([...this.permAuthKey.id].reverse()).toString();
    const nonce = bigIntFromBytes(randomBytes(8)).toString();
    const msg_id = this.timeManager.generateId();
    const serializer = new TLSerialization({mtproto: true});
    serializer.storeObject({
      _: 'bind_auth_key_inner',
      nonce,
      temp_auth_key_id: bigIntFromBytes([...this.authKey.id].reverse()).toString(),
      perm_auth_key_id: permAuthKeyIdLong,
      temp_session_id: bigIntFromBytes([...this.sessionId].reverse()).toString(),
      expires_at: expiresAt
    }, 'BindAuthKeyInner');
    const body = serializer.getBytes(true);
    const encrypted = await this.getEncryptedOutput({
      body,
      msg_id,
      seq_no: 0
    }, true);
    this.authKey.wrappedBinding = true;
    delete this.authKey.wrapBindPromise;
    this.connectionInited = false;
    this.wrapApiCall('auth.bindTempAuthKey', {
      perm_auth_key_id: permAuthKeyIdLong,
      nonce,
      expires_at: expiresAt,
      encrypted_message: encrypted
    }, {
      msg_id
    });
  }

  pushMessage(message, options) {
    let promise;
    if(!options.notContentRelated || options.noResponse) {
      promise = deferredPromise();
    }
    this.sentMessages[message.msg_id] = Object.assign(message, options, promise ? {deferred: promise} : undefined);
    this.pendingMessages[message.msg_id] = 0;
    if(!options.noSchedule) {
      this.scheduleRequest();
    }
    if(isObject(options)) {
      options.messageId = message.msg_id;
    }
    return promise;
  }

  pushResend(messageId, delay = 100) {
    const log = this.log.bindPrefix('pushResend');
    const sentMessage = this.sentMessages[messageId];
    if(!sentMessage) {
      log.warn('no sentMessage', messageId);
      return;
    }
    const value = delay ? Date.now() + delay : 0;
    if(sentMessage.container) {
      for(const innerMsgId of sentMessage.inner) {
        this.pushResend(innerMsgId, delay);
      }
      log('deleting container', messageId);
      delete this.sentMessages[messageId];
    } else {
      if(this.pendingMessages[messageId] !== undefined &&
        this.pendingMessages[messageId] <= value) {
        log('already pending', messageId);
        return;
      }
      this.pendingMessages[messageId] = value;
    }
    if(sentMessage.acked) {
      log.error('acked message?', messageId);
    }
    log('push', messageId, delay);
    this.scheduleRequest(delay);
  }

  isStopped() {
    return (this.isForcedStopped?.() ?? false) && !this.isFileNetworker;
  }

  performScheduledRequest() {
    const log = this.log.bindPrefix('performScheduledRequest');
    if(this.isStopped()) {
      log('is stopped');
      return false;
    }
    let lengthOverflow = false;
    let hasApiCall, hasHttpWait;
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      hasApiCall = hasHttpWait = false;
    }
    if(this.pendingAcks.length) {
      const ackMsgIds = this.pendingAcks.splice(0, Math.min(8192, this.pendingAcks.length));
      this.wrapMtpMessage({
        _: 'msgs_ack',
        msg_ids: ackMsgIds
      }, {
        canCleanup: true,
        notContentRelated: true,
        noSchedule: true
      });
      log.debug('acking messages', ackMsgIds);
      if(this.pendingAcks.length) {
        lengthOverflow = true;
      }
    }
    const pendingResendReqLength = this.pendingResendReq.length;
    if(pendingResendReqLength) {
      const msgIds = this.pendingResendReq.splice(0, Math.min(8192, pendingResendReqLength));
      const options = Object.assign({}, RESEND_OPTIONS, {resending: new Set(msgIds)});
      this.wrapMtpMessage({
        _: 'msg_resend_req',
        msg_ids: msgIds
      }, options);
      const sentMessage = this.sentMessages[options.messageId];
      msgIds.forEach((msgId) => {
        this.sentResendReq.set(msgId, sentMessage);
      });
      log.debug('resending requests', options.messageId, msgIds);
      if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
        hasApiCall = true;
      }
      if(this.pendingResendReq.length) {
        lengthOverflow = true;
      }
    }
    let outMessage;
    const messages = [];
    let messagesByteLen = 0;
    const keys = sortLongsArray(Object.keys(this.pendingMessages));
    for(const messageId of keys) {
      const message = this.sentMessages[messageId];
      if(message?.body) {
        const messageByteLength = message.body.length + 32;
        if((messagesByteLen + messageByteLength) > 655360) { // 640 Kb
          log.warn('length overflow', messageId, messagesByteLen, messageByteLength);
          lengthOverflow = true;
          if(outMessage) { // if it's not a first message
            break;
          }
        }
        messages.push(message);
        messagesByteLen += messageByteLength;
        if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
          if(message.isAPI) {
            hasApiCall = true;
          } else if(message.longPoll) {
            hasHttpWait = true;
          }
        }
        outMessage = message;
      } else {
        log.error('no body', messageId);
      }
      delete this.pendingMessages[messageId];
    }
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      if(!import.meta.env.VITE_MTPROTO_HAS_WS || this.transport instanceof HTTP) {
        if(hasApiCall && !hasHttpWait) {
          const options = Object.assign({}, HTTP_WAIT_OPTIONS, {noSchedule: true});
          this.wrapMtpCall('http_wait', {
            max_delay: 500,
            wait_after: 150,
            max_wait: 3000
          }, options);
          const message = this.sentMessages[options.messageId];
          messages.push(message);
          delete this.pendingMessages[message.msg_id];
          log('appended http_wait', message.msg_id);
        }
      }
    }
    if(!messages.length) {
      log('no messages to send');
      return;
    }
    let noResponseMsgs;
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      noResponseMsgs = messages.filter((message) => message.noResponse).map((message) => message.msg_id);
    }
    if(messages.length > 1) {
      const container = this.generateContainerMessage(messagesByteLen, messages);
      outMessage = container.messageWithBody;
      this.sentMessages[outMessage.msg_id] = container.message;
    } else {
      this.sentMessages[outMessage.msg_id] = outMessage;
    }
    const promise = this.sendEncryptedRequest(outMessage);
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      if(!import.meta.env.VITE_MTPROTO_HAS_WS || this.transport instanceof HTTP) {
        this.handleSentEncryptedRequestHTTP(promise, outMessage, noResponseMsgs);
      }
    }
    this.cleanupSent();
    if(lengthOverflow) {
      log('scheduling next request because of overflow');
      this.scheduleRequest();
    }
  }

  clearNextReq() {
    const log = this.log.bindPrefix('clearNextReq').debug;
    if(!this.nextReq) {
      log('nothing to clear');
      return;
    }
    // * can have nextReq without nextReqTimeout
    if(this.nextReqTimeout) {
      log('clear');
      clearTimeout(this.nextReqTimeout);
      this.nextReqTimeout = 0;
    }
    this.nextReq = 0;
  }

  scheduleRequest(delay) {
    const log = this.log.bindPrefix('scheduleRequest').debug;
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      if(!import.meta.env.VITE_MTPROTO_HAS_WS || this.transport instanceof HTTP) {
        if(this.offline) {
          this.checkConnection('forced schedule');
        }
        delay || (delay = 0); // set zero timeout to pack other messages too
      }
    }
    const nextReq = Date.now() + (delay || 0);
    if(this.nextReq && (delay === undefined || this.nextReq <= nextReq)) {
      log('already has nextReq', this.nextReq, nextReq);
      return;
    }
    log('delay', delay);
    const cb = () => {
      if(perf) {
        log('timeout delay', performance.now() - perf);
      }
      this.clearNextReq();
      if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
        if(!import.meta.env.VITE_MTPROTO_HAS_WS || this.transport instanceof HTTP) {
          if(this.offline) {
            log('cancel scheduled');
            return;
          }
        }
      }
      this.performScheduledRequest();
    };
    let perf;
    if(delay !== undefined) {
      perf = performance.now();
      if(this.nextReqTimeout) {
        clearTimeout(this.nextReqTimeout);
        this.nextReqTimeout = 0;
      }
      this.nextReq = nextReq;
      this.nextReqTimeout = ctx.setTimeout(cb, delay);
    } else {
      cb();
    }
  }
}

Object.assign(
  MTPNetworker.prototype,
  transportLifecycleMethods,
  cryptoMethods,
  messageProcessorMethods
);
