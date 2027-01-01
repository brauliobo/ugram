import MTPNetworker from '@lib/mtproto/networker';
import {Authorizer} from '@lib/mtproto/authorizer';
import {DcConfigurator} from '@lib/mtproto/dcConfigurator';
import {MTAuthKey} from '@lib/mtproto/authKey';
import {ConnectionStatus} from '@lib/mtproto/connectionStatus';
import transportController from '@lib/mtproto/transports/controller';
import bytesToHex from '@helpers/bytes/bytesToHex';
import {randomBytes} from '@helpers/random';
import {assertRequiredParams} from './codec';

/**
 * Replaces the network below ApiManager: the key exchange, the sockets and MTProto
 * encryption. Everything else of the networker stays real, including TL serialization of
 * requests and parsing of answers. Only test code imports this module.
 *
 * `link.connect(info, receive, connectivity)` returns `send(msgId, body)`.
 */
export function installTransport(link) {
  const wrapApiCall = MTPNetworker.prototype.wrapApiCall;
  const changeTransport = MTPNetworker.prototype.changeTransport;
  const destroy = MTPNetworker.prototype.destroy;
  Object.assign(MTPNetworker.prototype, {
    wrapApiCall(method, params = {}, options = {}) {
      try {
        assertRequiredParams(method, params);
      } catch(err) {
        link.fail(err);
      }

      return wrapApiCall.call(this, method, params, options);
    },

    changeTransport(transport) {
      if(!transport) {
        this.telegramSend?.close?.();
        this.telegramSend = undefined;
      }
      return changeTransport.call(this, transport);
    },

    destroy() {
      this.telegramSend?.close?.();
      this.telegramSend = undefined;
      return destroy.call(this);
    },

    sendEncryptedRequest(message) {
      if(!this.telegramSend) {
        this.setConnectionStatus(ConnectionStatus.Connected, undefined, false);
        this.telegramSend = link.connect(
          {authKey: bytesToHex(this.authKey.key), dcId: this.dcId, connectionType: this.connectionType},
          (messageId, bytes) => {
            this.lastResponseTime = Date.now();
            this.processMessage(this.parseResponseMessageBody(bytes), messageId, this.sessionId, Date.now());
          },
          (online) => {
            if(!this.transport) {
              return;
            }
            online ? this.onTransportOpen() : this.setConnectionStatus(ConnectionStatus.Closed);
          }
        );
      }
      this.telegramSend(message.msg_id, message.body.slice());
      return Promise.resolve();
    }
  });
  Object.defineProperty(MTPNetworker.prototype, 'connectionType', {
    configurable: true,
    get() {
      return this.isFileDownload ? 'download' : this.isFileUpload ? 'upload' : 'client';
    }
  });

  Authorizer.prototype.auth = function(dcId, temp) {
    const authKey = () => ({authKey: new MTAuthKey(randomBytes(256), randomBytes(8)), serverSalt: randomBytes(8)});
    return Promise.resolve(temp ? undefined : authKey());
  };

  DcConfigurator.prototype.chooseServer = () => ({send() {}, destroy() {}});
  // The app probes real sockets to pick a transport; here a WebSocket is always there.
  transportController.pingTransports = () => Promise.resolve({https: false, websocket: true});
}
