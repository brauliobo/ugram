import SuperMessagePort from '@lib/superMessagePort';
import { MOUNT_CLASS_TO } from '@config/debug';
export const LOTTIE_ITEM_DESTROYED = 'ITEM_DESTROYED';

export class LottieMessagePort extends SuperMessagePort {
    constructor() {
        super('LOTTIE');
        this.lastIndex = -1;
    }
    getNextWorkerIndex() {
        return this.lastIndex = (this.lastIndex + 1) % this.sendPorts.length;
    }
    invokeLottie(workerId, method, payload, transfer) {
        return this.invokeAs(method, payload, this.sendPorts[workerId], transfer);
    }
    invokeLottieVoid(workerId, method, payload, transfer) {
        this.invokeVoidAs(method, payload, this.sendPorts[workerId], transfer);
    }
    getWorkerIndexForName(name) {
        let hash = 0;
        for (let i = 0; i < name.length; ++i) {
            hash = (hash * 31 + name.charCodeAt(i)) | 0;
        }
        return Math.abs(hash) % this.sendPorts.length;
    }
    suspendAllTabPlayers(suspend) {
        for (const port of this.sendPorts) {
            this.invokeVoidAs(suspend ? 'suspendTab' : 'resumeTab', undefined, port);
        }
    }
    terminateAll() {
        const ports = this.sendPorts.slice();
        for (const port of ports) {
            this.invokeVoidAs('terminate', undefined, port);
            this.detachPort(port);
        }
    }
}
const lottieMessagePort = new LottieMessagePort();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.lottieMessagePort = lottieMessagePort);
export default lottieMessagePort;
