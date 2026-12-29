import {TLDeserialization, TLSerialization} from '@lib/mtproto/tl_utils';
import CryptoWorker from '@lib/crypto/cryptoMessagePort';
import longToBytes from '@helpers/long/longToBytes';
import {nextRandomUint, randomBytes} from '@helpers/random';
import HTTP from '@lib/mtproto/transports/http';
import bigInt from 'big-integer';
import bufferConcats from '@helpers/bytes/bufferConcats';
import bytesCmp from '@helpers/bytes/bytesCmp';
import bytesCmpConstTime from '@helpers/bytes/bytesCmpConstTime';
import bytesToHex from '@helpers/bytes/bytesToHex';
import makeError from '@helpers/makeError';
import {MessageKeyUtils} from '@lib/mtproto/messageKeyUtils';

export const cryptoMethods = {
  generateContainerMessage(messagesByteLen, messages) {
    const container = new TLSerialization({
      mtproto: true,
      startMaxLength: messagesByteLen + 64
    });
    container.storeInt(0x73f1f8dc, 'CONTAINER[id]');
    container.storeInt(messages.length, 'CONTAINER[count]');
    const innerMessages = messages.map((message, i) => {
      container.storeLong(message.msg_id, 'CONTAINER[' + i + '][msg_id]');
      container.storeInt(message.seq_no, 'CONTAINER[' + i + '][seq_no]');
      container.storeInt(message.body.length, 'CONTAINER[' + i + '][bytes]');
      container.storeRawBytes(message.body, 'CONTAINER[' + i + '][body]');
      return message.msg_id;
    });
    const message = {
      msg_id: this.timeManager.generateId(),
      seq_no: this.generateSeqNo(true),
      container: true,
      inner: innerMessages,
      notContentRelated: true
    };
    this.log.warn('container', message.msg_id, message.seq_no, innerMessages);
    return {
      message,
      messageWithBody: Object.assign({body: container.getBytes(true)}, message)
    };
  },

  async getEncryptedMessage(dataWithPadding, padding, v1) {
    const msgKey = await MessageKeyUtils.getMsgKey(this.authKey.key, padding && v1 ? dataWithPadding.subarray(0, -padding) : dataWithPadding, false, v1);
    const messageKeyData = await MessageKeyUtils.getAesKeyIv((v1 ? this.permAuthKey : this.authKey).key, msgKey, false, v1);
    const encryptedBytes = await CryptoWorker.invokeCrypto('aes-encrypt', dataWithPadding, messageKeyData.aesKey, messageKeyData.aesIv);
    return {
      bytes: encryptedBytes,
      msgKey,
      messageKeyData
    };
  },

  async getDecryptedMessage(msgKey, encryptedData) {
    const messageKeyData = await MessageKeyUtils.getAesKeyIv(this.authKey.key, msgKey, true);
    return CryptoWorker.invokeCrypto('aes-decrypt', encryptedData, messageKeyData.aesKey, messageKeyData.aesIv);
  },

  async getEncryptedOutput(message, v1) {
    const messageLength = message.body.length;
    const data = new TLSerialization({
      startMaxLength: messageLength + 2048
    });
    if(v1) {
      const random = randomBytes(128 / 8);
      data.storeIntBytes(random, 128, 'random');
    } else {
      data.storeIntBytes(this.serverSalt, 64, 'salt');
      data.storeIntBytes(this.sessionId, 64, 'session_id');
    }
    data.storeLong(message.msg_id, 'message_id');
    data.storeInt(message.seq_no, 'seq_no');
    data.storeInt(messageLength, 'message_data_length');
    data.storeRawBytes(message.body, 'message_data');
    let paddingLength = (16 - (data.getOffset() % 16)) + 16 * (1 + nextRandomUint(8) % 5);
    if(v1) {
      paddingLength = (32 + messageLength) % 16;
      if(paddingLength) {
        paddingLength = 16 - paddingLength;
      }
    }
    const padding = randomBytes(paddingLength);
    const dataWithPadding = bufferConcats(data.getBuffer(), padding);
    const encryptedResult = await this.getEncryptedMessage(dataWithPadding, paddingLength, v1);
    const request = new TLSerialization({
      startMaxLength: encryptedResult.bytes.length + 256
    });
    request.storeIntBytes((v1 ? this.permAuthKey : this.authKey).id, 64, 'auth_key_id');
    request.storeIntBytes(encryptedResult.msgKey, 128, 'msg_key');
    request.storeRawBytes(encryptedResult.bytes, 'encrypted_data');
    const requestData = request.getBytes(true);
    return requestData;
  },

  async sendEncryptedRequest(message) {
    const log = this.log.bindPrefix('sendEncryptedRequest');
    const requestData = await this.getEncryptedOutput(message);
    if(!this.transport) {
      log.error('trying to send something when offline', this.transport, this);
    }
    log.debug('sending', message, [message.msg_id].concat(message.inner || []), requestData.length);
    const promise = this.transport ? this.transport.send(requestData) : Promise.reject({});
    if(!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
      return promise;
    }
    if(import.meta.env.VITE_MTPROTO_HAS_WS && !(this.transport instanceof HTTP)) {
      return promise;
    }
    const baseError = makeError('NETWORK_BAD_RESPONSE');
    baseError.code = 406;
    return promise.then((result) => {
      if(!result?.byteLength) {
        throw baseError;
      }
      return result;
    }, (error) => {
      if(error !== baseError) {
        const newError = makeError('NETWORK_BAD_REQUEST');
        newError.originalError = error;
        error = newError;
      }
      throw error;
    });
  },

  async onTransportData(data, packetTime = Date.now()) {
    try {
      const response = await this.parseResponse(data);
      this.processMessage(response.response, response.messageId, response.sessionId, packetTime);
    } catch(e) {
      this.log.error('onTransportData parse error', e?.message || e, e?.stack);
    }
  },

  async parseResponse(responseBuffer) {
    this.lastResponseTime = Date.now();
    let deserializer = new TLDeserialization(responseBuffer);
    const authKeyId = deserializer.fetchIntBytes(64, true, 'auth_key_id');
    if(!bytesCmp(authKeyId, this.authKey.id)) {
      const hex = bytesToHex(authKeyId.slice().reverse());
      const possibleNumber = 0xffffffff - parseInt(hex, 16);
      throw new Error('[MT] Invalid auth_key_id error: ' + possibleNumber + ' ' + hex);
    }
    const msgKey = deserializer.fetchIntBytes(128, true, 'msg_key');
    const encryptedData = deserializer.fetchRawBytes(responseBuffer.byteLength - deserializer.getOffset(), true, 'encrypted_data');
    const dataWithPadding = await this.getDecryptedMessage(msgKey, encryptedData);
    const calcMsgKey = await MessageKeyUtils.getMsgKey(this.authKey.key, dataWithPadding, true);
    if(!bytesCmpConstTime(msgKey, calcMsgKey)) {
      this.log.warn('[MT] msg_keys', msgKey, calcMsgKey);
      this.updateSession(); // fix 28.01.2020
      throw new Error('[MT] server msgKey mismatch, updating session');
    }
    deserializer = new TLDeserialization(dataWithPadding, {mtproto: true});
    deserializer.fetchIntBytes(64, true, 'salt'); // need
    const sessionId = deserializer.fetchIntBytes(64, true, 'session_id');
    const messageId = deserializer.fetchLong('message_id');
    if(!bytesCmp(sessionId, this.sessionId) &&
      (!this.prevSessionId || !bytesCmp(sessionId, this.prevSessionId))) {
      this.log.warn('sessions', sessionId, this.sessionId, this.prevSessionId, dataWithPadding);
      throw new Error('[MT] Invalid server session_id: ' + bytesToHex(sessionId));
    }
    const seqNo = deserializer.fetchInt('seq_no');
    const totalLength = dataWithPadding.byteLength;
    const messageBodyLength = deserializer.fetchInt('message_data[length]');
    let offset = deserializer.getOffset();
    if((messageBodyLength % 4) ||
      messageBodyLength > (totalLength - offset)) {
      throw new Error('[MT] Invalid body length: ' + messageBodyLength);
    }
    const messageBody = deserializer.fetchRawBytes(messageBodyLength, true, 'message_data');
    offset = deserializer.getOffset();
    const paddingLength = totalLength - offset;
    if(paddingLength < 12 || paddingLength > 1024) {
      throw new Error('[MT] Invalid padding length: ' + paddingLength);
    }
    const response = this.parseResponseMessageBody(messageBody);
    return {
      response,
      messageId,
      sessionId,
      seqNo
    };
  },

  parseResponseMessageBody(messageBody) {
    const deserializer = new TLDeserialization(messageBody, {
      mtproto: true,
      override: {
        mt_message: (result, field, activeDeserializer = deserializer) => {
          result.msg_id = activeDeserializer.fetchLong(field + '[msg_id]');
          result.seqno = activeDeserializer.fetchInt(field + '[seqno]');
          result.bytes = activeDeserializer.fetchInt(field + '[bytes]');
          const offset = activeDeserializer.getOffset();
          try {
            result.body = activeDeserializer.fetchObject('Object', field + '[body]');
          } catch(e) {
            this.log.error('parse error', e.message, e.stack);
            result.body = {
              _: 'parse_error',
              error: e
            };
          }
          if(activeDeserializer.getOffset() !== (offset + result.bytes)) {
            activeDeserializer.setOffset(offset + result.bytes);
          }
        },
        mt_rpc_result: (result, field, activeDeserializer = deserializer) => {
          result.req_msg_id = activeDeserializer.fetchLong(field + '[req_msg_id]');
          const sentMessage = this.sentMessages[result.req_msg_id];
          const type = sentMessage && sentMessage.resultType || 'Object';
          if(result.req_msg_id && !sentMessage) {
            return;
          }
          try {
            result.result = activeDeserializer.fetchObject(type, field + '[result]');
          } catch(e) {
            this.log.error('rpc_result parse error', type, e?.message, e?.stack);
            result.result = {
              _: 'rpc_error',
              error_code: 500,
              error_message: `TL_PARSE_ERROR: ${e?.message || String(e)}`
            };
          }
        }
      }
    });
    return deserializer.fetchObject('', 'INPUT');
  },

  applyServerSalt(newServerSalt) {
    const serverSalt = longToBytes(newServerSalt);
    this.serverSalt = new Uint8Array(serverSalt);
    this.onServerSalt?.(this.serverSalt);
  },

  applyServerTime(messageId) {
    const serverTime = bigInt(messageId).shiftRight(32).toJSNumber();
    this.log('applying server time', serverTime);
    return this.timeManager.applyServerTime(serverTime);
  }
};
