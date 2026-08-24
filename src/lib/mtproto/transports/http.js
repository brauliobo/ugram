var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import pause from '@helpers/schedulers/pause';
import { logger, LogTypes } from '@lib/logger';
import Modes from '@config/modes';
import transportController from '@lib/mtproto/transports/controller';
// import networkStats from '@lib/mtproto/networkStats';
const TEST_DROPPING_REQUESTS = undefined;
export default class HTTP {
    constructor(dcId, url, logSuffix) {
        this.dcId = dcId;
        this.url = url;
        this.pending = [];
        this.debug = Modes.debug && false;
        let logTypes = LogTypes.Error | LogTypes.Log;
        if (this.debug)
            logTypes |= LogTypes.Debug;
        this.log = logger(`HTTP-${dcId}` + logSuffix, logTypes);
        this.log('constructor');
        this.connected = false;
    }
    _send(body, mode, timeoutMs = 30000) {
        this.debug && this.log.debug('-> body length to send:', body.length);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), timeoutMs);
        // networkStats.addSent(this.dcId, length);
        return fetch(this.url, { method: 'POST', body: body, mode, signal: controller.signal })
            .then((response) => __awaiter(this, void 0, void 0, function* () {
            if (response.status !== 200 && !mode) {
                response.arrayBuffer().then((buffer) => {
                    this.log.error('not 200', new TextDecoder('utf-8').decode(new Uint8Array(buffer)));
                });
                throw response;
            }
            this.setConnected(true);
            // * test resending by dropping random request
            if (TEST_DROPPING_REQUESTS && this.dcId === TEST_DROPPING_REQUESTS && Math.random() > .5) {
                controller.abort();
                throw 'test';
            }
            const buffer = yield response.arrayBuffer();
            // networkStats.addReceived(this.dcId, buffer.byteLength);
            return new Uint8Array(buffer);
        })).catch((err) => {
            this.setConnected(false);
            throw err;
        }).finally(() => {
            clearTimeout(timeout);
        });
    }
    setConnected(connected) {
        if (this.connected === connected || this.destroyed) {
            return;
        }
        this.connected = connected;
        if (import.meta.env.VITE_MTPROTO_AUTO && Modes.multipleTransports) {
            transportController.setTransportValue('https', connected);
        }
    }
    destroy() {
        this.setConnected(false);
        this.destroyed = true;
        this.pending.forEach((pending) => pending.reject());
        this.pending.length = 0;
    }
    send(body) {
        if (this.noScheduler) {
            return this._send(body);
        }
        else {
            const promise = new Promise((resolve, reject) => {
                this.pending.push({ resolve, reject, body });
            });
            this.releasePending();
            return promise;
        }
    }
    /**
     * ! will resend the request on error
     */
    releasePending() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.releasing)
                return;
            this.releasing = true;
            // this.log('-> messages to send:', this.pending.length);
            for (let i = 0; i < this.pending.length; ++i) {
                const pending = this.pending[i];
                const { body, resolve } = pending;
                try {
                    const result = yield this._send(body);
                    resolve(result);
                    this.pending.splice(i, 1);
                }
                catch (err) {
                    this.log.error('Send plain request error:', err);
                    yield pause(5000);
                }
                --i;
            }
            this.releasing = false;
        });
    }
}
