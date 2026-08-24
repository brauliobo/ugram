import { logger, LogTypes } from '@lib/logger';
import Modes from '@config/modes';
import EventListenerBase from '@helpers/eventListenerBase';
import ctx from '@environment/ctx';
const TEST_NO_WEBSOCKET = false;
// let closeSocketBefore = Date.now() + 30e3;
// let closeSocketAfter = Date.now() + 10e3;
export default class Socket extends EventListenerBase {
    constructor(dcId, url, logSuffix) {
        super();
        this.dcId = dcId;
        this.url = url;
        this.debug = Modes.debug && false;
        this.handleOpen = () => {
            this.log('opened');
            this.clearConnectionTimeout();
            this.debug && this.log.debug('sending init packet');
            this.dispatchEvent('open');
        };
        this.handleError = (e) => {
            this.log.error('handleError', e);
            this.close();
        };
        this.handleClose = (e) => {
            this.log('closed', e /* , this.pending, this.ws.bufferedAmount */);
            this.removeListeners();
            this.dispatchEvent('close');
        };
        this.handleMessage = (event) => {
            this.debug && this.log.debug('<-', 'handleMessage', /* event,  */ event.data.byteLength);
            this.dispatchEvent('message', event.data);
        };
        this.send = (body) => {
            this.debug && this.log.debug('-> body length to send:', body.length);
            this.ws.send(body);
        };
        if (TEST_NO_WEBSOCKET) {
            this.url = url = 'wss://localhost:8081';
        }
        let logTypes = LogTypes.Error | LogTypes.Log;
        if (this.debug)
            logTypes |= LogTypes.Debug;
        this.log = logger(`WS-${dcId}` + logSuffix, logTypes);
        this.log('constructor');
        this.connect();
    }
    removeListeners() {
        if (!this.ws) {
            return;
        }
        this.ws.removeEventListener('open', this.handleOpen);
        this.ws.removeEventListener('close', this.handleClose);
        this.ws.removeEventListener('error', this.handleError);
        this.ws.removeEventListener('message', this.handleMessage);
        this.ws = undefined;
        this.clearConnectionTimeout();
    }
    connect() {
        this.ws = new WebSocket(this.url, 'binary');
        this.ws.binaryType = 'arraybuffer';
        this.ws.addEventListener('open', this.handleOpen);
        this.ws.addEventListener('close', this.handleClose);
        this.ws.addEventListener('error', this.handleError);
        this.ws.addEventListener('message', this.handleMessage);
        this.connectionTimeout = ctx.setTimeout(() => {
            this.handleError(new Error('CONNECTION_TIMEOUT'));
        }, 7500);
        // if(Date.now() < closeSocketBefore) {
        // if(Date.now() >= closeSocketAfter) {
        //   this.ws.close();
        // }
    }
    close() {
        if (!this.ws) {
            return;
        }
        this.log('close execution');
        try {
            this.ws.close();
        }
        catch (err) {
        }
        this.handleClose();
    }
    clearConnectionTimeout() {
        clearTimeout(this.connectionTimeout);
        this.connectionTimeout = undefined;
    }
}
