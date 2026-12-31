/*
export function throttleWithTickEnd<F extends AnyToVoidFunction>(fn: F) {
  return throttleWith(onTickEnd, fn);
}

export function throttleWithNow<F extends AnyToVoidFunction>(fn: F) {
  return throttleWith(runNow, fn);
}

export function onTickEnd(cb: NoneToVoidFunction) {
  Promise.resolve().then(cb);
}

function runNow(fn: NoneToVoidFunction) {
  fn();
} */
let fastRafCallbacks;
export function fastRaf(callback) {
    if (!fastRafCallbacks) {
        fastRafCallbacks = [callback];
        requestAnimationFrame(() => {
            const currentCallbacks = fastRafCallbacks;
            fastRafCallbacks = undefined;
            currentCallbacks.forEach((cb) => cb());
        });
    }
    else {
        fastRafCallbacks.push(callback);
    }
}
let fastRafConventionalCallbacks, processing = false;
export function fastRafConventional(callback) {
    if (!fastRafConventionalCallbacks) {
        fastRafConventionalCallbacks = [callback];
        requestAnimationFrame(() => {
            processing = true;
            for (let i = 0; i < fastRafConventionalCallbacks.length; ++i) {
                fastRafConventionalCallbacks[i]();
            }
            fastRafConventionalCallbacks = undefined;
            processing = false;
        });
    }
    else if (processing) {
        callback();
    }
    else {
        fastRafConventionalCallbacks.push(callback);
    }
}
let rafPromise;
export function fastRafPromise() {
    if (rafPromise)
        return rafPromise;
    rafPromise = new Promise((resolve) => fastRaf(() => resolve()));
    rafPromise.then(() => {
        rafPromise = undefined;
    });
    return rafPromise;
}
export function doubleRaf() {
    return new Promise((resolve) => {
        fastRaf(() => {
            fastRaf(resolve);
        });
    });
}
export function scheduleNextFrame(callback, fallbackMs = 0) {
    if (typeof requestAnimationFrame !== 'function') {
        const timer = setTimeout(callback, 0);
        return () => clearTimeout(timer);
    }
    if (!fallbackMs) {
        const id = requestAnimationFrame(callback);
        return () => cancelAnimationFrame(id);
    }
    let done = false;
    const finish = () => {
        if (done) {
            return;
        }
        done = true;
        clearTimeout(timer);
        cancelAnimationFrame(rafId);
        callback();
    };
    const timer = setTimeout(finish, fallbackMs);
    const rafId = requestAnimationFrame(finish);
    return () => {
        if (done) {
            return;
        }
        done = true;
        clearTimeout(timer);
        cancelAnimationFrame(rafId);
    };
}
export function nextFramePromise(fallbackMs = 32) {
    return new Promise((resolve) => {
        scheduleNextFrame(resolve, fallbackMs);
    });
}
export function scheduleIdle(callback, timeoutMs = 1500) {
    if (typeof requestIdleCallback === 'function') {
        const id = requestIdleCallback(() => callback(), { timeout: timeoutMs });
        return () => {
            if (typeof cancelIdleCallback === 'function') {
                cancelIdleCallback(id);
            }
        };
    }
    const timer = setTimeout(callback, 0);
    return () => clearTimeout(timer);
}
