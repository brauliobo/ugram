import { createMemo } from 'solid-js';
export default function createMemoOrReturn(valueOrGetter, callback) {
    return typeof (valueOrGetter) === 'function' ?
        // @ts-ignore
        createMemo(() => callback(valueOrGetter())) :
        // @ts-ignore
        callback(valueOrGetter);
}
