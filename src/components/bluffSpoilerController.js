import { MOUNT_CLASS_TO } from '@config/debug';
import { logger } from '@lib/logger';
import animationIntersector from '@components/animationIntersector';
import { hasSpoilerRendererFailed } from '@components/spoilerRendererConnection';
class BluffSpoilerController {
    static isWorkerSimSupported() {
        var _a;
        if (hasSpoilerRendererFailed())
            return false;
        return (_a = this.workerSimSupported) !== null && _a !== void 0 ? _a : (this.workerSimSupported = typeof (OffscreenCanvas) !== 'undefined' && !!new OffscreenCanvas(1, 1).getContext('webgl2'));
    }
    /**
     * Observe if the element is reconnected to the DOM, in case there is still a reference to it
     */
    static observeReconnection(element, onReconnect) {
        const weakRef = new WeakRef(element);
        if (!this.allWeakRefs.find((ref) => ref.deref() === element))
            this.allWeakRefs.push(weakRef);
        this.reconnectCallbacks.set(element, onReconnect);
        this.initReconnectionInterval();
    }
    static initReconnectionInterval() {
        if (this.reconnectIntervalId)
            return;
        this.log('Initializing reconnection interval');
        this.reconnectIntervalId = window.setInterval(() => {
            this.allWeakRefs = this.allWeakRefs.filter((weakRef) => {
                const el = weakRef.deref();
                if (!el)
                    return false;
                const animations = animationIntersector.getAnimations(el);
                const reconnectCallback = this.reconnectCallbacks.get(el);
                if (!(animations === null || animations === void 0 ? void 0 : animations.length) && el.isConnected) {
                    reconnectCallback(el);
                    this.log('Reconnected element');
                }
                return true;
            });
            if (!this.allWeakRefs.length) {
                window.clearInterval(this.reconnectIntervalId);
                this.reconnectIntervalId = undefined;
                this.log('Removing reconnection interval');
            }
        }, this.RECONNECT_INTERVAL);
    }
}
BluffSpoilerController.log = logger('bluff-spoiler');
BluffSpoilerController.allWeakRefs = [];
BluffSpoilerController.reconnectCallbacks = new WeakMap();
BluffSpoilerController.RECONNECT_INTERVAL = 250;
export default BluffSpoilerController;
MOUNT_CLASS_TO['BluffSpoilerController'] = BluffSpoilerController;
