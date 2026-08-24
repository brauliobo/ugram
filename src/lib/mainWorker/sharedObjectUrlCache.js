import { isObjectURL } from '@helpers/objectUrlUtils';
import ObjectUrlCacheBudget from '@lib/mainWorker/objectUrlCacheBudget';
import objectUrlRegistry from '@lib/mainWorker/objectUrlRegistry';
import Modes from '@config/modes';
const caches = new Set();
export function releaseSharedObjectURLsWhere(predicate) {
    for (const cache of caches) {
        cache.evictWhere(predicate);
    }
}
export function resetSharedObjectURLCaches() {
    for (const cache of caches) {
        cache.reset();
    }
}
export default class SharedObjectUrlCache {
    constructor(options, registry = objectUrlRegistry) {
        this.options = options;
        this.registry = registry;
        this.entries = new Map();
        this.budget = new ObjectUrlCacheBudget(options.maxURLs, options.maxBytes);
        caches.add(this);
    }
    create(key, blob, pinned = false) {
        var _a;
        const owner = this.options.getOwner(key);
        const previousUrl = (_a = this.entries.get(owner)) === null || _a === void 0 ? void 0 : _a.url;
        const url = this.registry.createShared(blob, owner);
        this.track(owner, key, url, blob.size, pinned);
        return { url, previousUrl: previousUrl !== url ? previousUrl : undefined };
    }
    getOrCreate(key, blob) {
        const owner = this.options.getOwner(key);
        const entry = this.entries.get(owner);
        if (entry) {
            this.budget.touch(owner);
            return entry.url;
        }
        return this.create(key, blob).url;
    }
    adopt(key, url, size = 0, pinned = false) {
        var _a, _b;
        const owner = this.options.getOwner(key);
        const previousUrl = (_a = this.entries.get(owner)) === null || _a === void 0 ? void 0 : _a.url;
        this.registry.setSharedOwnerURL(owner, url, size);
        if (isObjectURL(url)) {
            this.track(owner, key, url, (_b = this.registry.getURLSize(url)) !== null && _b !== void 0 ? _b : size, pinned);
        }
        else {
            this.forget(owner);
        }
        return { url, previousUrl: previousUrl !== url ? previousUrl : undefined };
    }
    touch(key) {
        this.budget.touch(this.options.getOwner(key));
    }
    isURLOwned(url) {
        return this.registry.hasOwners(url);
    }
    delete(key, expectedUrl) {
        const owner = this.options.getOwner(key);
        const entry = this.entries.get(owner);
        if (!entry || (expectedUrl !== undefined && entry.url !== expectedUrl)) {
            return false;
        }
        this.evict(owner, entry);
        return true;
    }
    evictWhere(predicate) {
        for (const [owner, entry] of [...this.entries]) {
            if (predicate(owner)) {
                this.evict(owner, entry);
            }
        }
    }
    reset() {
        this.entries.clear();
        this.budget.clear();
    }
    track(owner, key, url, size, pinned = false) {
        this.entries.set(owner, { key, url });
        // * pinned entries are exempt from the budget; the kill switch exempts
        // * everything, so the LRU never evicts and mirrors are never invalidated
        if (pinned || Modes.noObjectUrlRevoke) {
            this.budget.delete(owner);
            return;
        }
        const evicted = this.budget.set(owner, url, size);
        for (const { key: evictedOwner, url: evictedUrl } of evicted) {
            const entry = this.entries.get(evictedOwner);
            if ((entry === null || entry === void 0 ? void 0 : entry.url) === evictedUrl) {
                this.evict(evictedOwner, entry);
            }
        }
    }
    evict(owner, entry) {
        var _a, _b;
        this.forget(owner);
        this.registry.releaseSharedOwnerURL(owner);
        (_b = (_a = this.options).onEvict) === null || _b === void 0 ? void 0 : _b.call(_a, entry.key, entry.url);
    }
    forget(owner) {
        this.entries.delete(owner);
        this.budget.delete(owner);
    }
}
