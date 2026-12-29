import Modes from '@config/modes';
import { logger, LogTypes } from '@lib/logger';
import Obfuscation from '@lib/mtproto/transports/obfuscation';
// import intermediatePacketCodec from '@lib/mtproto/transports/intermediate';
import abridgedPacketCodec from '@lib/mtproto/transports/abridged';
// import paddedIntermediatePacketCodec from '@lib/mtproto/transports/padded';
import { ConnectionStatus } from '@lib/mtproto/connectionStatus';
import transportController from '@lib/mtproto/transports/controller';
import bytesToHex from '@helpers/bytes/bytesToHex';
// import networkStats from '@lib/mtproto/networkStats';
import ctx from '@environment/ctx';
export default class TcpObfuscated {
    // private debugPayloads: MTPNetworker['debugRequests'] = [];
    constructor(Connection, dcId, url, logSuffix, retryTimeout) {
        this.Connection = Connection;
        this.dcId = dcId;
        this.url = url;
        this.logSuffix = logSuffix;
        this.retryTimeout = retryTimeout;
        this.codec = abridgedPacketCodec;
        this.obfuscation = new Obfuscation();
        this.pending = [];
        this.debug = Modes.debug && false /* true */;
        this.connected = false;
        this.autoReconnect = true;
        this.onNetworkOffline = () => {
            if(this.reconnectTimeout !== undefined) {
                clearTimeout(this.reconnectTimeout);
                this.reconnectTimeout = undefined;
            }
            if(this.connection) {
                this.close();
            } else {
                this.clear();
            }
            if(this.networker) {
                this.networker.setConnectionStatus(ConnectionStatus.Closed);
                this.pending.length = 0;
            }
        };
        this.onNetworkOnline = () => {
            if(!this.autoReconnect) {
                return;
            }
            if(this.reconnectTimeout !== undefined) {
                clearTimeout(this.reconnectTimeout);
                this.reconnectTimeout = undefined;
            }
            if(!this.connection) {
                this.reconnect();
            } else if(!this.connected) {
                this.forceReconnect();
            }
        };
        this.onOpen = async () => {
            this.connected = true;
            if (import.meta.env.VITE_MTPROTO_AUTO && Modes.multipleTransports) {
                transportController.setTransportOpened('websocket');
            }
            const initPayload = await this.obfuscation.init(this.codec);
            if (!this.connected) {
                return;
            }
            this.connection.send(initPayload);
            if (this.networker) {
                this.pending.length = 0; // ! clear queue and reformat messages to container, because if sending simultaneously 10+ messages, connection will die
                this.networker.onTransportOpen();
            } /*  else {
              for(const pending of this.pending) {
                if(pending.encoded && pending.body) {
                  pending.encoded = this.encodeBody(pending.body);
                }
              }
            } */
            setTimeout(() => {
                this.releasePending();
            }, 0);
        };
        this.onMessage = async (buffer) => {
            // networkStats.addReceived(this.dcId, buffer.byteLength);
            const time = Date.now();
            const decoded = await this.obfuscation.decode(new Uint8Array(buffer));
            if (this.networker) { // authenticated!
                const packets = typeof this.codec.readPackets === 'function' ?
                    this.codec.readPackets(decoded) :
                    [this.codec.readPacket(decoded)];
                for(const packet of packets) {
                    void this.networker.onTransportData(packet, time);
                }
                return;
            }
            const data = this.codec.readPacket(decoded);
            // console.log('got hex:', data.hex);
            const pending = this.pending.shift();
            if (!pending) {
                this.debug && this.log.debug('no pending for res:', bytesToHex(data));
                return;
            }
            pending.resolve(data);
        };
        this.onClose = () => {
            this.clear();
            let needTimeout, retryAt;
            if (this.autoReconnect) {
                const time = Date.now();
                const diff = time - this.lastCloseTime;
                needTimeout = !isNaN(diff) && diff < this.retryTimeout ? this.retryTimeout - diff : 0;
                retryAt = time + needTimeout;
            }
            if (this.networker) {
                this.networker.setConnectionStatus(ConnectionStatus.Closed, retryAt);
                this.pending.length = 0;
            }
            if (this.autoReconnect) {
                this.log('will try to reconnect after timeout:', needTimeout / 1000);
                this.reconnectTimeout = ctx.setTimeout(this.reconnect, needTimeout);
            }
            else {
                this.log('reconnect isn\'t needed');
            }
        };
        /**
         * invoke only when closed
         */
        this.reconnect = () => {
            if (this.reconnectTimeout !== undefined) {
                clearTimeout(this.reconnectTimeout);
                this.reconnectTimeout = undefined;
            }
            if (this.connection) {
                return;
            }
            this.log('trying to reconnect...');
            this.lastCloseTime = Date.now();
            if (!this.networker) {
                for (const pending of this.pending) {
                    if (pending.bodySent) {
                        pending.bodySent = false;
                    }
                }
            }
            else {
                this.networker.setConnectionStatus(ConnectionStatus.Connecting);
            }
            this.connect();
        };
        let logTypes = LogTypes.Error | LogTypes.Log;
        if (this.debug)
            logTypes |= LogTypes.Debug;
        this.log = logger(`TCP-${dcId}` + logSuffix, logTypes);
        this.log('constructor');
        if(typeof ctx !== 'undefined' && typeof ctx.addEventListener === 'function') {
            ctx.addEventListener('offline', this.onNetworkOffline);
            ctx.addEventListener('online', this.onNetworkOnline);
        }
        this.connect();
    }
    clear() {
        if (import.meta.env.VITE_MTPROTO_AUTO && Modes.multipleTransports) {
            if (this.connected) {
                transportController.setTransportClosed('websocket');
            }
        }
        this.connected = false;
        if (this.connection) {
            this.connection.removeEventListener('open', this.onOpen);
            this.connection.removeEventListener('close', this.onClose);
            this.connection.removeEventListener('message', this.onMessage);
            this.connection = undefined;
        }
    }
    forceReconnect() {
        this.close();
        this.reconnect();
    }
    destroy() {
        if(typeof ctx !== 'undefined' && typeof ctx.removeEventListener === 'function') {
            ctx.removeEventListener('offline', this.onNetworkOffline);
            ctx.removeEventListener('online', this.onNetworkOnline);
        }
        this.setAutoReconnect(false);
        this.close();
        if (this.obfuscation) {
            this.obfuscation.destroy();
        }
        this.pending.forEach((pending) => {
            if (pending.reject) {
                pending.reject();
            }
        });
        this.pending.length = 0;
    }
    close() {
        const connection = this.connection;
        if (connection) {
            const connected = this.connected;
            this.clear();
            if (connected) { // wait for buffered messages if they are there
                connection.addEventListener('message', this.onMessage);
                connection.addEventListener('close', () => {
                    connection.removeEventListener('message', this.onMessage);
                }, { once: true });
                connection.close();
            }
        }
    }
    /**
     * Will connect if enable and disconnected \
     * Will reset reconnection timeout if disable
     */
    setAutoReconnect(enable) {
        this.autoReconnect = enable;
        if (!enable) {
            if (this.reconnectTimeout !== undefined) {
                clearTimeout(this.reconnectTimeout);
                this.reconnectTimeout = undefined;
            }
        }
        else if (!this.connection && this.reconnectTimeout === undefined) {
            this.reconnect();
        }
    }
    connect() {
        if(this.connection) {
            this.close();
        }
        if(typeof navigator !== 'undefined' && navigator.onLine === false) {
            if(this.networker) {
                this.networker.setConnectionStatus(ConnectionStatus.Closed);
            }
            if(this.autoReconnect && this.reconnectTimeout === undefined) {
                this.reconnectTimeout = ctx.setTimeout(this.reconnect, this.retryTimeout);
            }
            return;
        }
        this.connection = new this.Connection(this.dcId, this.url, this.logSuffix);
        this.connection.addEventListener('open', this.onOpen);
        this.connection.addEventListener('close', this.onClose);
        this.connection.addEventListener('message', this.onMessage);
    }
    changeUrl(url) {
        if (this.url === url) {
            return;
        }
        this.url = url;
        this.forceReconnect();
    }
    encodeBody(body) {
        const toEncode = this.codec.encodePacket(body);
        // this.log('send before obf:', /* body.hex, nonce.hex, */ toEncode.hex);
        const encoded = this.obfuscation.encode(toEncode);
        // this.log('send after obf:', enc.hex);
        return encoded;
    }
    send(body) {
        this.debug && this.log.debug('-> body length to pending:', body.length);
        const encoded = /* this.connected ? this.encodeBody(body) :  */ undefined;
        // return;
        if (this.networker) {
            this.pending.push({ body, encoded });
            this.releasePending();
        }
        else {
            const promise = new Promise((resolve, reject) => {
                this.pending.push({ resolve, reject, body, encoded });
            });
            this.releasePending();
            return promise;
        }
    }
    async releasePending( /* tt = false */) {
        var _a;
        if (!this.connected || this.releasingPending) {
            // this.connect();
            return;
        }
        this.releasingPending = true;
        /* if(!tt) {
          this.releasePendingDebounced();
          return;
        } */
        // this.log('-> messages to send:', this.pending.length);
        let length = this.pending.length;
        let sent = false;
        // for(let i = length - 1; i >= 0; --i) {
        for (let i = 0; i < length; ++i) {
            const pending = this.pending[i];
            if (!pending) {
                break;
            }
            const { body, bodySent } = pending;
            if (body && !bodySent) {
                // this.debugPayloads.push({before: body.slice(), after: enc});
                this.debug && this.log.debug('-> body length to send:', body.length);
                // if(!encoded) {
                //   encoded = pending.encoded = this.encodeBody(body);
                // }
                const encoded = (_a = pending.encoded) !== null && _a !== void 0 ? _a : (pending.encoded = await this.encodeBody(body));
                if (!this.connected) {
                    break;
                }
                // networkStats.addSent(this.dcId, encoded.byteLength);
                this.connection.send(encoded);
                if (!pending.resolve) { // remove if no response needed
                    this.pending.splice(i--, 1);
                    length--;
                }
                else {
                    pending.bodySent = true;
                }
                sent = true;
                // delete pending.body;
            }
        }
        this.releasingPending = undefined;
        if (this.pending.length && sent) {
            this.releasePending();
        }
    }
}
