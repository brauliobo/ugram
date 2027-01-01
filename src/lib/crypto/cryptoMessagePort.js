import SuperMessagePort from '@lib/superMessagePort';
import { MOUNT_CLASS_TO } from '@config/debug';
import { IS_WORKER } from '@helpers/context';
export class CryptoMessagePort extends SuperMessagePort {
    constructor() {
        super('CRYPTO');
        this.lastIndex = -1;
    }
    // TODO: Transfer transferables on result tasks?
    invokeCryptoNew({ method, args, transfer }) {
        const payload = { method, args };
        const listeners = this.listeners['invoke'];
        if (listeners === null || listeners === void 0 ? void 0 : listeners.size) { // already in worker
            const unwrap = (value) => value instanceof SuperMessagePort.TransferableResult ? value.value : value;
            let result = listeners.values().next().value.callback(payload);
            if (result instanceof Promise) {
                return result.then(unwrap);
            }
            result = unwrap(result);
            if (!IS_WORKER) {
                result = Promise.resolve(result);
            }
            return result;
        }
        const sendPortIndex = method === 'aes-encrypt' || method === 'aes-decrypt' ?
            this.lastIndex = (this.lastIndex + 1) % this.sendPorts.length :
            0;
        // @ts-ignore
        return this.invoke('invoke', payload, undefined, this.sendPorts[sendPortIndex], transfer);
    }
    invokeCrypto(method, ...args) {
        return this.invokeCryptoNew({ method, args });
    }
    sendToOnePort(port) {
        this.invokeVoid('port', undefined, this.sendPorts[0], [port]);
    }
}
const cryptoMessagePort = new CryptoMessagePort();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.cryptoMessagePort = cryptoMessagePort);
export default cryptoMessagePort;
