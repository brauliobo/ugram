import { notifyAll } from '@helpers/context';
import EventListenerBase from '@helpers/eventListenerBase';
let socketId = 0;
;
;
;
;
export default class SocketProxied extends EventListenerBase {
    constructor(dcId, url, logSuffix) {
        super();
        this.dcId = dcId;
        this.url = url;
        this.id = ++socketId;
        socketsProxied.set(this.id, this);
        const task = {
            type: 'socketProxy',
            payload: {
                type: 'setup',
                payload: {
                    dcId,
                    url,
                    logSuffix
                },
                id: this.id
            }
        };
        notifyAll(task);
    }
    send(payload) {
        const task = {
            type: 'socketProxy',
            payload: {
                type: 'send',
                payload,
                id: this.id
            }
        };
        notifyAll(task);
    }
    close() {
        const task = {
            type: 'socketProxy',
            payload: {
                type: 'close',
                id: this.id
            }
        };
        notifyAll(task);
    }
}
export const socketsProxied = new Map();
