export async function requestPersistentStorage() {
    var _a, _b, _c, _d;
    if(typeof navigator === 'undefined' || !((_a = navigator.storage) === null || _a === void 0 ? void 0 : _a.persist)) {
        return {persisted: false, newlyGranted: false};
    }
    const wasPersisted = (_d = await ((_c = (_b = navigator.storage).persisted) === null || _c === void 0 ? void 0 : _c.call(_b))) !== null && _d !== void 0 ? _d : false;
    const persisted = wasPersisted || (await navigator.storage.persist());
    return {persisted, newlyGranted: persisted && !wasPersisted};
}
