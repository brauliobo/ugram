// * Jolly Cobra's animation.ts
import { fastRaf } from '@helpers/schedulers';
import deferredPromise from '@helpers/cancellablePromise';
const instances = new Map();
export function createAnimationInstance(key) {
    cancelAnimationByKey(key);
    const instance = {
        isCancelled: false,
        deferred: deferredPromise()
    };
    instances.set(key, instance);
    instance.deferred.then(() => {
        if (getAnimationInstance(key) === instance) {
            instances.delete(key);
        }
    });
    return instance;
}
export function getAnimationInstance(key) {
    return instances.get(key);
}
export function cancelAnimationByKey(key) {
    const instance = getAnimationInstance(key);
    if (instance) {
        instance.isCancelled = true;
        instance.deferred.resolve();
    }
}
export function animateSingle(tick, key, instance) {
    if (!instance) {
        instance = createAnimationInstance(key);
    }
    fastRaf(() => {
        if (instance.isCancelled) {
            return;
        }
        if (tick()) {
            animateSingle(tick, key, instance);
        }
        else {
            instance.deferred.resolve();
        }
    });
    return instance.deferred;
}
export function animate(tick) {
    fastRaf(() => {
        if (tick()) {
            animate(tick);
        }
    });
}
