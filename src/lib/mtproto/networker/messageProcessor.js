import {LogTypes} from '@lib/logger';
import HTTP from '@lib/mtproto/transports/http';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import makeError from '@helpers/makeError';
import {TEST_NO_ACKS, TEST_RESEND_RPC} from '@lib/mtproto/networker/constants';

let testingResendingRpc = !!TEST_RESEND_RPC;

export const messageProcessorMethods = {
  ackMessage(msgId) {
    if(TEST_NO_ACKS) {
      this.log('skipping sending ack', msgId);
      return;
    }
    this.pendingAcks.push(msgId);
    let delay;
    if(import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      if(!import.meta.env.VITE_MTPROTO_HAS_WS || this.transport instanceof HTTP) {
        delay = 30000;
      }
    }
    this.scheduleRequest(delay);
  },

  /**
   * will clear `msg_resend_req` message from sentMessages when all messages are acked
   */
  processResentReqMessage(messageId) {
    const resendRequestMessage = this.sentResendReq.get(messageId);
    if(resendRequestMessage) {
      resendRequestMessage.resending.delete(messageId);
      if(!resendRequestMessage.resending.size) {
        delete this.sentMessages[resendRequestMessage.msg_id];
      }
      this.sentResendReq.delete(messageId);
    }
  },

  reqResend(msgId) {
    this.log.debug('req resend', msgId);
    if(!this.pendingResendReq.includes(msgId)) {
      this.pendingResendReq.push(msgId);
    }
    this.scheduleRequest(100);
  },

  cleanupSent() {
    const log = this.log.bindPrefix('cleanupSent', this.debug ? LogTypes.Log : LogTypes.None);
    let notEmpty = false;
    const sentMessages = this.sentMessages;
    log.group('start');
    Object.keys(sentMessages).forEach((msgId) => {
      const message = sentMessages[msgId];
      if(message.canCleanup && this.pendingMessages[msgId] === undefined) {
        log('clean canCleanup', msgId);
        delete sentMessages[msgId];
      } else if(message.container) {
        for(const innerMsgId of message.inner) {
          if(sentMessages[innerMsgId]) {
            log(`clean failed, found item=${innerMsgId} in container=${msgId}`);
            notEmpty = true;
            return;
          }
        }
        log('clean container', msgId);
        delete sentMessages[msgId];
      } else {
        log('clean failed', msgId);
        notEmpty = true;
      }
    });
    log('end', notEmpty);
    log.groupEnd();
    return !notEmpty;
  },

  processMessageAck(messageId) {
    const sentMessage = this.sentMessages[messageId];
    if(sentMessage && !sentMessage.acked) {
      sentMessage.acked = true;
    }
  },

  processError(rawError) {
    const matches = (rawError.error_message || '').match(/^([A-Z_0-9]+\b)(: (.+))?/) || [];
    rawError.error_code = rawError.error_code;
    const error = makeError(matches[1] || 'UNKNOWN', matches[3] || ('CODE#' + rawError.error_code + ' ' + rawError.error_message));
    error.originalError = rawError;
    error.code = !rawError.error_code || rawError.error_code <= 0 ? 500 : rawError.error_code;
    return error;
  },

  resend() {
    this.log.warn('resending all messages');
    const sentMessages = this.sentMessages;
    for(const id in sentMessages) {
      const msg = sentMessages[id];
      if(msg.body || msg.container) {
        this.pushResend(id);
      }
    }
    if(this.transport.connection) {
      this.clearPingDelayDisconnect();
      this.sendPingDelayDisconnect();
    }
  },

  // * https://core.telegram.org/mtproto/service_messages_about_messages#notice-of-ignored-error-message
  processMessage(message, messageId, sessionId, packetTime) {
    const log = this.log.bindPrefix('processMessage');
    if(message._ === 'messageEmpty') {
      log.warn('messageEmpty', message, messageId);
      return;
    }
    const msgidInt = parseInt(messageId.substr(0, -10), 10);
    if(msgidInt % 2) {
      log.warn('server even message id', messageId);
      return;
    }
    log.debug('process message', message._, messageId, packetTime ? Date.now() - packetTime : undefined);
    this.pingDelayDisconnectDeferred?.resolve('any message');
    switch(message._) {
      case 'msg_container': {
        for(const innerMessage of message.messages) {
          this.processMessage(innerMessage, innerMessage.msg_id, sessionId);
        }
        break;
      }
      case 'bad_server_salt': {
        log('bad server salt', message);
        this.applyServerSalt(message.new_server_salt);
        if(this.sentMessages[message.bad_msg_id]) {
          this.pushResend(message.bad_msg_id);
        }
        this.ackMessage(messageId);
        break;
      }
      case 'bad_msg_notification': {
        log.error('bad msg notification', message);
        switch(message.error_code) {
          case 16: // * msg_id too low
          case 17: // * msg_id too high
          case 32: // * msg_seqno too low
          case 33: // * msg_seqno too high
          case 64: { // * invalid container
            const changedTimeOffset = this.applyServerTime(messageId);
            if(message.error_code === 17 || changedTimeOffset) {
              this.updateSession();
            }
            const badMessage = this.updateSentMessage(message.bad_msg_id);
            if(badMessage) {
              this.pushResend(badMessage.msg_id);
            }
          }
        }
        break;
      }
      case 'message': {
        if(this.lastServerMessages.has(messageId)) {
          log.warn('server same messageId', messageId);
          this.ackMessage(messageId);
          return;
        }
        this.lastServerMessages.add(messageId);
        if(this.lastServerMessages.size > 100) {
          const first = this.lastServerMessages.values().next().value;
          this.lastServerMessages.delete(first);
        }
        this.processMessage(message.body, message.msg_id, sessionId);
        break;
      }
      case 'new_session_created': {
        this.ackMessage(messageId);
        log.debug('new_session_created', message);
        this.processMessageAck(message.first_msg_id);
        this.applyServerSalt(message.server_salt);
        if(!this.isFileNetworker) {
          this.getBaseDcId().then((baseDcId) => {
            if(baseDcId === this.dcId) {
              this.updatesProcessor?.(message);
            }
          });
        }
        break;
      }
      case 'msgs_ack': {
        log.debug('got acks', message.msg_ids);
        for(const msgId of message.msg_ids) {
          this.processMessageAck(msgId);
        }
        break;
      }
      case 'msg_detailed_info': {
        const sentMessage = this.sentMessages[message.msg_id];
        if(!sentMessage) {
          this.ackMessage(message.answer_msg_id);
          break;
        }
        // * continue to resend below
      }
      case 'msg_new_detailed_info': {
        if(this.pendingAcks.includes(message.answer_msg_id)) {
          break;
        }
        this.reqResend(message.answer_msg_id);
        break;
      }
      case 'msgs_state_info': { // https://core.telegram.org/mtproto/service_messages_about_messages#informational-message-regarding-status-of-messages
        const sentMessageId = message.req_msg_id;
        const sentMessage = this.sentMessages[sentMessageId]; // should be msg_resend_req or msgs_state_req
        log('got msgs_state_info', sentMessageId);
        if(sentMessage) {
          delete this.sentMessages[sentMessageId];
        }
        const arr = [
          [this.lastResendReq, this.pendingResendReq]
        ];
        for(const [lastResend, pendingResend] of arr) {
          if(lastResend?.reqMsgId === sentMessageId && pendingResend.length) {
            for(const badMsgId of lastResend.msgIds) {
              indexOfAndSplice(pendingResend, badMsgId);
            }
          }
        }
        break;
      }
      case 'rpc_result': {
        if(TEST_RESEND_RPC && message.result._ === TEST_RESEND_RPC && testingResendingRpc) {
          testingResendingRpc = undefined;
          this.reqResend(messageId);
          break;
        }
        this.ackMessage(messageId);
        const sentMessageId = message.req_msg_id;
        const sentMessage = this.sentMessages[sentMessageId];
        this.processMessageAck(sentMessageId);
        if(sentMessage) {
          const {deferred} = sentMessage;
          const {result} = message;
          if(result._ === 'rpc_error') {
            const error = this.processError(result);
            log('rpc error', sentMessage.humanReadable, sentMessageId, error.type);
            deferred?.reject(error);
          } else {
            log('rpc result', sentMessage.humanReadable, sentMessageId);
            deferred?.resolve(result);
            if(sentMessage.isAPI && !this.connectionInited) {
              this.connectionInited = true;
            }
          }
          this.processResentReqMessage(messageId);
          delete this.sentMessages[sentMessageId];
        } else {
          log('rpc result for unknown message:', sentMessageId);
        }
        break;
      }
      case 'pong': { // * https://core.telegram.org/mtproto/service_messages#ping-messages-pingpong - These messages don't require acknowledgments
        const pingId = message.ping_id;
        if(this.lastPingDelayDisconnectId === pingId) {
          const deferred = this.pingDelayDisconnectDeferred;
          if(deferred) {
            deferred.resolve('pong');
          } else {
            log('ping deferred deleted', pingId);
          }
        }
        break;
      }
      default:
        this.ackMessage(messageId);
        this.updatesProcessor?.(message);
        break;
    }
  }
};
