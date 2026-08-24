import { createStore, unwrap } from 'solid-js/store';
function getAtPath(obj, path) {
    return path.reduce((o, k) => (o == null ? o : o[k]), obj);
}
function setArgsToValue(storeSnapshot, rawArgs) {
    const path = rawArgs.slice(0, -1);
    const last = rawArgs[rawArgs.length - 1];
    if (typeof (last) === 'function') {
        const prev = getAtPath(storeSnapshot, path);
        return { path, value: last(prev) };
    }
    return { path, value: last };
}
export function createMirroredStore(channelName, initial) {
    const originId = crypto.randomUUID();
    const ch = new BroadcastChannel(channelName);
    const [store, _setStore] = createStore(initial);
    let ready = false;
    // Отправляем привет и снапшот состояния при подключении
    ch.postMessage({ type: 'hello', originId, state: unwrap(store) });
    ch.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.originId === originId)
            return;
        if (msg.type === 'hello') {
            // Ответим своим снапшотом
            ch.postMessage({
                type: 'state',
                originId,
                state: unwrap(store)
            });
            return;
        }
        if (msg.type === 'state' && !ready) {
            // Первичная синхронизация
            _setStore(msg.state);
            ready = true;
            return;
        }
        if (msg.type === 'set') {
            // Применяем чужое изменение
            // @ts-ignore
            _setStore(...msg.path, msg.value);
        }
    };
    // Обёртка над setStore: применяем локально и рассылаем «интент»
    function setStore(...args) {
        // вычисляем финальное value (если был апдейтер-функция)
        const { path, value } = setArgsToValue(unwrap(store), args);
        // @ts-ignore
        _setStore(...path, value);
        const wire = { type: 'set', originId, path, value };
        ch.postMessage(wire);
    }
    return [
        store,
        setStore
    ];
}
