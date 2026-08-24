const loadedURLs = new Set();
const pendingLoads = new Map();
export function hasLoadedURL(url) {
    return loadedURLs.has(url);
}
export function markLoadedURL(url) {
    loadedURLs.add(url);
}
export function beginLoadedURLLoad(url) {
    var _a;
    const load = { valid: true, url };
    const loads = (_a = pendingLoads.get(url)) !== null && _a !== void 0 ? _a : new Set();
    loads.add(load);
    pendingLoads.set(url, loads);
    return load;
}
export function finishLoadedURLLoad(load, loaded) {
    const loads = pendingLoads.get(load.url);
    loads === null || loads === void 0 ? void 0 : loads.delete(load);
    if (!(loads === null || loads === void 0 ? void 0 : loads.size)) {
        pendingLoads.delete(load.url);
    }
    if (loaded && load.valid) {
        markLoadedURL(load.url);
    }
    load.valid = false;
}
export function forgetLoadedURL(url) {
    loadedURLs.delete(url);
    const loads = pendingLoads.get(url);
    if (loads) {
        for (const load of loads) {
            load.valid = false;
        }
        pendingLoads.delete(url);
    }
}
