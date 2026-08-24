export function wrapObject(obj, observing, stateProxy) {
    var _a;
    if (!obj || typeof (obj) !== 'object')
        return obj;
    // Не переоборачивать, если уже проксирован
    if (obj.__wrapped)
        return obj;
    const wrappers = new Map();
    const proxy = new Proxy(obj, {
        get(target, prop, receiver) {
            const v = Reflect.get(target, prop, receiver);
            // только перехватываем вызовы методов из белого списка
            if (typeof (v) === 'function' &&
                observing.methods.includes(String(prop))) {
                // мемоизируем обёртку на конкретный метод
                let fn = wrappers.get(prop);
                if (!fn) {
                    fn = function (...args) {
                        var _a;
                        // важно сохранить корректный this
                        (_a = observing.onCallBefore) === null || _a === void 0 ? void 0 : _a.call(observing);
                        const result = v.apply(target, args);
                        const onCallResult = observing.onCall({
                            target,
                            method: String(prop),
                            args,
                            result,
                            state: stateProxy
                        });
                        return onCallResult !== null && onCallResult !== void 0 ? onCallResult : result;
                    };
                    wrappers.set(prop, fn);
                }
                return fn;
            }
            return v;
        }
    });
    // маркер для защиты от двойного проксирования
    Object.defineProperty(proxy, '__wrapped', {
        value: true,
        enumerable: false,
        configurable: false,
        writable: false
    });
    (_a = observing.onWrap) === null || _a === void 0 ? void 0 : _a.call(observing, proxy);
    return proxy;
}
export default function createObservedState(state, { onSet, observe }) {
    // --- верхний Proxy для state ---
    const stateProxy = new Proxy(state, {
        get(target, prop, receiver) {
            const value = Reflect.get(target, prop, receiver);
            // автоматически отдаём обёрнутый history
            if (observe[prop]) {
                return wrapObject(value, observe[prop], stateProxy);
            }
            return value;
        },
        set(target, prop, value, receiver) {
            const oldValue = (() => {
                try {
                    return Reflect.get(target, prop, receiver);
                }
                catch (err) {
                    return undefined;
                }
            })();
            // если подменяют history — переоборачиваем
            const nextValue = observe[prop] ? wrapObject(value, observe[prop], stateProxy) : value;
            const ok = Reflect.set(target, prop, nextValue, receiver);
            if (ok) {
                // ВАЖНО: не дублируем вашу уже существующую логику внутри setter'ов.
                // Этот onSet — «универсальный хук»: используйте его, если нужна доп. реакция.
                onSet === null || onSet === void 0 ? void 0 : onSet({ prop, value: nextValue, oldValue, state: stateProxy });
            }
            return ok;
        }
    });
    // первичная обёртка history (если нужно сразу)
    for (const key in observe) {
        observe[key].key = key;
        state[key] = wrapObject(state[key], observe[key], stateProxy);
    }
    return stateProxy;
}
