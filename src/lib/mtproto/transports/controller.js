var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import App from '@config/app';
import deferredPromise from '@helpers/cancellablePromise';
import EventListenerBase from '@helpers/eventListenerBase';
import pause from '@helpers/schedulers/pause';
import { DcConfigurator } from '@lib/mtproto/dcConfigurator';
export class MTTransportController extends EventListenerBase {
    constructor() {
        super(true);
        this.opened = new Map();
        /* this.addEventListener('change', (opened) => {
          this.dispatchEvent('transport', opened.get('websocket') || !opened.get('https') ? 'websocket' : 'https');
        }); */
        this.addEventListener('change', (opened) => {
            if (!opened.get('websocket')) {
                this.waitForWebSocket();
            }
        });
        // setTimeout(() => {
        // this.waitForWebSocket();
        // }, 200); // wait for first transport so won't have delay for first WS
    }
    pingTransports() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const dcConfigurator = (_a = this.dcConfigurator) !== null && _a !== void 0 ? _a : (this.dcConfigurator = new DcConfigurator());
            const timeout = 2000;
            const transports = this.transports = {
                https: dcConfigurator.chooseServer(App.baseDcId, 'client', 'https', false),
                websocket: dcConfigurator.chooseServer(App.baseDcId, 'client', 'websocket', false)
            };
            const httpPromise = deferredPromise();
            this.transports.https._send(new Uint8Array(), 'no-cors')
                .then(() => httpPromise.resolve(true), () => httpPromise.resolve(false));
            setTimeout(() => httpPromise.resolve(false), timeout);
            const websocketPromise = deferredPromise();
            const socket = transports.websocket;
            socket.setAutoReconnect(false);
            socket.connection.addEventListener('close', () => websocketPromise.resolve(false), { once: true });
            socket.connection.addEventListener('open', () => websocketPromise.resolve(true), { once: true });
            setTimeout(() => {
                if (websocketPromise.isFulfilled || websocketPromise.isRejected) {
                    return;
                }
                if (socket.connection) {
                    socket.connection.close();
                }
                websocketPromise.resolve(false);
            }, timeout);
            const [isHttpAvailable, isWebSocketAvailable] = yield Promise.all([httpPromise, websocketPromise]);
            for (const transportType in transports) {
                const transport = transports[transportType];
                transport.destroy();
            }
            const result = {
                https: isHttpAvailable || this.opened.get('https') > 0,
                websocket: isWebSocketAvailable || this.opened.get('websocket') > 0
            };
            // result.websocket = false;
            return result;
        });
    }
    waitForWebSocket() {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.pinging)
                return;
            this.pinging = true;
            while (true) {
                const { https, websocket } = yield this.pingTransports();
                if (https || websocket) {
                    this.dispatchEvent('transport', websocket || !https ? 'websocket' : 'https');
                }
                if (websocket) {
                    break;
                }
                yield pause(10000);
            }
            this.pinging = false;
        });
    }
    setTransportValue(type, value) {
        let length = this.opened.get(type) || 0;
        length += value ? 1 : -1;
        this.opened.set(type, length);
        this.dispatchEvent('change', this.opened);
    }
    setTransportOpened(type) {
        return this.setTransportValue(type, true);
    }
    setTransportClosed(type) {
        return this.setTransportValue(type, false);
    }
}
const transportController = new MTTransportController();
export default transportController;
