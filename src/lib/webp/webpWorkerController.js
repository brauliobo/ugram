import { MOUNT_CLASS_TO } from '@config/debug';
import deferredPromise from '@helpers/cancellablePromise';
;
export class WebpWorkerController {
    constructor() {
        this.convertPromises = {};
    }
    init() {
        this.worker = new Worker(new URL('./webp.worker.js', import.meta.url), { type: 'module' });
        this.worker.addEventListener('message', (e) => {
            const task = e.data;
            const payload = task.payload;
            const promise = this.convertPromises[payload.fileName];
            if (promise) {
                payload.bytes ? promise.resolve(payload.bytes) : promise.reject();
                delete this.convertPromises[payload.fileName];
            }
        });
    }
    postMessage(data) {
        if (this.init) {
            this.init();
            this.init = null;
        }
        this.worker.postMessage(data);
    }
    convert(fileName, bytes) {
        if (this.convertPromises.hasOwnProperty(fileName)) {
            return this.convertPromises[fileName];
        }
        const convertPromise = deferredPromise();
        this.postMessage({ type: 'convertWebp', payload: { fileName, bytes } });
        return this.convertPromises[fileName] = convertPromise;
    }
}
const webpWorkerController = new WebpWorkerController();
MOUNT_CLASS_TO.webpWorkerController = webpWorkerController;
export default webpWorkerController;
