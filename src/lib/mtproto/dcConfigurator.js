/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import Modes from '@config/modes';
import App from '@config/app';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import HTTP from '@lib/mtproto/transports/http';
import Socket from '@lib/mtproto/transports/websocket';
import TcpObfuscated from '@lib/mtproto/transports/tcpObfuscated';
import { IS_WEB_WORKER } from '@helpers/context';
import { getEnvironment } from '@environment/utils';
import SocketProxied from '@lib/mtproto/transports/socketProxied';
const TEST_SUFFIX = Modes.test ? '_test' : '';
const PREMIUM_SUFFIX = '_premium';
const RETRY_TIMEOUT_CLIENT = 3000;
const RETRY_TIMEOUT_DOWNLOAD = 3000;
export function getTelegramConnectionSuffix(connectionType) {
    return connectionType === 'client' ? '' : '-1';
}
// A dcId can arrive from the service worker's `stream/` route, i.e. from a URL any page
// can craft: interpolated unchecked it turns the endpoint into an attacker-chosen host
// (`1.evil.com/` -> wss://kws1.evil.com/-1.web.telegram.org/apiws). Telegram has exactly
// five DCs, so validate here, before the value can reach a URL or a storage key.
export function assertValidDcId(dcId) {
    const id = +dcId;
    if (!Number.isInteger(id) || id < 1 || id > 5) {
        throw new Error('[MT] invalid dcId: ' + dcId);
    }
    return id;
}
function validateConnectionId(dcId, connectionType) {
    if(connectionType !== 'cdn') return assertValidDcId(dcId);
    if(!Number.isSafeInteger(dcId) || dcId <= 0 || dcId > 65535) throw new Error('Invalid CDN id');
    return dcId;
}

export function constructTelegramWebSocketUrl(_dcId, connectionType, premium) {
    if (!import.meta.env.VITE_MTPROTO_HAS_WS) {
        return;
    }
    const dcId = validateConnectionId(_dcId, connectionType);
    const suffix = getTelegramConnectionSuffix(connectionType);
    const path = connectionType !== 'client' ? 'apiws' + TEST_SUFFIX + (premium ? PREMIUM_SUFFIX : '') : ('apiws' + TEST_SUFFIX);
    const chosenServer = `wss://${App.suffix.toLowerCase()}ws${dcId}${suffix}.web.telegram.org/${path}`;
    return chosenServer;
}
export class DcConfigurator {
    constructor() {
        this.sslSubdomains = ['pluto', 'venus', 'aurora', 'vesta', 'flora'];
        this.dcOptions = Modes.test ?
            [
                { id: 1, host: '149.154.175.10', port: 80 },
                { id: 2, host: '149.154.167.40', port: 80 },
                { id: 3, host: '149.154.175.117', port: 80 }
            ] :
            [
                { id: 1, host: '149.154.175.50', port: 80 },
                { id: 2, host: '149.154.167.50', port: 80 },
                { id: 3, host: '149.154.175.100', port: 80 },
                { id: 4, host: '149.154.167.91', port: 80 },
                { id: 5, host: '149.154.171.5', port: 80 }
            ];
        this.chosenServers = {};
        this.transportSocket = (dcId, connectionType, premium) => {
            if (!import.meta.env.VITE_MTPROTO_HAS_WS) {
                return;
            }
            const chosenServer = constructTelegramWebSocketUrl(dcId, connectionType, premium);
            const logSuffix = connectionType === 'upload' ? '-U' : connectionType === 'download' ? '-D' : '';
            const retryTimeout = connectionType === 'client' ? RETRY_TIMEOUT_CLIENT : RETRY_TIMEOUT_DOWNLOAD;
            let oooohLetMeLive;
            if (import.meta.env.VITE_MTPROTO_SW || !import.meta.env.VITE_SAFARI_PROXY_WEBSOCKET) {
                oooohLetMeLive = Socket;
            }
            else {
                oooohLetMeLive = (getEnvironment().IS_SAFARI && IS_WEB_WORKER && typeof (SocketProxied) !== 'undefined') /* || true */ ? SocketProxied : Socket;
            }
            return new TcpObfuscated(oooohLetMeLive, dcId, chosenServer, logSuffix, retryTimeout);
        };
        this.transportHTTP = (dcId, connectionType, premium) => {
            if (!import.meta.env.VITE_MTPROTO_HAS_HTTP) {
                return;
            }
            let chosenServer;
            if (Modes.ssl || !Modes.http) {
                const suffix = getTelegramConnectionSuffix(connectionType);
                const subdomain = this.sslSubdomains[dcId - 1] + suffix;
                const path = Modes.test ? 'apiw_test1' : 'apiw1';
                chosenServer = 'https://' + subdomain + '.web.telegram.org/' + path;
            }
            else {
                for (const dcOption of this.dcOptions) {
                    if (dcOption.id === dcId) {
                        chosenServer = 'http://' + dcOption.host + (dcOption.port !== 80 ? ':' + dcOption.port : '') + '/apiw1';
                        break;
                    }
                }
            }
            const logSuffix = connectionType === 'upload' ? '-U' : connectionType === 'download' ? '-D' : '';
            return new HTTP(dcId, chosenServer, logSuffix);
        };
    }
    chooseServer(dcId, connectionType = 'client', transportType = Modes.transport, reuse = true, premium) {
        /* if(transportType === 'websocket' && !Modes.multipleConnections) {
          connectionType = 'client';
        } */
        dcId = validateConnectionId(dcId, connectionType);
        if (!this.chosenServers.hasOwnProperty(transportType)) {
            this.chosenServers[transportType] = {
                cdn: {},
                client: {},
                download: {},
                upload: {}
            };
        }
        const servers = this.chosenServers[transportType][connectionType];
        if (!(dcId in servers)) {
            servers[dcId] = [];
        }
        const transports = servers[dcId];
        if (!transports.length || !reuse /*  || (upload && transports.length < 1) */) {
            let transport;
            if (import.meta.env.VITE_MTPROTO_HAS_WS && import.meta.env.VITE_MTPROTO_HAS_HTTP) {
                transport = (transportType === 'websocket' ? this.transportSocket : this.transportHTTP)(dcId, connectionType, premium);
            }
            else if (!import.meta.env.VITE_MTPROTO_HTTP) {
                transport = this.transportSocket(dcId, connectionType, premium);
            }
            else {
                transport = this.transportHTTP(dcId, connectionType, premium);
            }
            if (!transport) {
                console.error('No chosenServer!', dcId);
                return null;
            }
            if (reuse) {
                transports.push(transport);
            }
            return transport;
        }
        return transports[0];
    }
    static removeTransport(obj, transport) {
        for (const transportType in obj) {
            // @ts-ignore
            for (const connectionType in obj[transportType]) {
                // @ts-ignore
                for (const dcId in obj[transportType][connectionType]) {
                    // @ts-ignore
                    const transports = obj[transportType][connectionType][dcId];
                    indexOfAndSplice(transports, transport);
                }
            }
        }
    }
}
