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
