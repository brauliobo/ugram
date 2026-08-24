import { MOUNT_CLASS_TO } from '@config/debug';
export class FramesCache {
    constructor() {
        this.cache = new Map();
    }
    static createCache() {
        const cache = {
            frames: new Map(),
            framesNew: new Map(),
            framesURLs: new Map(),
            clearCache: () => {
                cache.framesNew.forEach((value) => {
                    var _a, _b;
                    (_b = (_a = value).close) === null || _b === void 0 ? void 0 : _b.call(_a);
                });
                cache.frames.clear();
                cache.framesNew.clear();
                cache.framesURLs.clear();
            },
            counter: 0
        };
        return cache;
    }
    getCache(name) {
        let cache = this.cache.get(name);
        if (!cache) {
            this.cache.set(name, cache = FramesCache.createCache());
        }
        else {
            // console.warn('[LottieCache] cache will be reused', cache);
        }
        ++cache.counter;
        return cache;
    }
    releaseCache(name) {
        const cache = this.cache.get(name);
        if (cache && !--cache.counter) {
            cache.clearCache();
            this.cache.delete(name);
            // console.warn('[LottieCache] released cache', cache);
        }
    }
    getCacheCounter(name) {
        const cache = this.cache.get(name);
        return cache === null || cache === void 0 ? void 0 : cache.counter;
    }
    generateName(name, width, height, color, toneIndex) {
        return [
            name,
            width,
            height,
            // color ? rgbaToHexa(color) : ''
            // color ? 'colored' : '',
            toneIndex || ''
        ].filter(Boolean).join('-');
    }
}
const framesCache = new FramesCache();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.framesCache = framesCache);
export default framesCache;
