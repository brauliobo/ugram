export default class ObjectUrlCacheBudget {
    constructor(maxURLs, maxBytes) {
        this.maxURLs = maxURLs;
        this.maxBytes = maxBytes;
        this.entries = new Map();
        this.urls = new Map();
        this.totalBytes = 0;
    }
    set(key, url, size = 0) {
        this.delete(key);
        const entry = { key, url, size };
        this.entries.set(key, entry);
        const retained = this.urls.get(url);
        if (retained) {
            retained.keys.set(key, size);
            if (size > retained.size) {
                this.totalBytes += size - retained.size;
                retained.size = size;
            }
        }
        else {
            this.urls.set(url, { keys: new Map([[key, size]]), size });
            this.totalBytes += size;
        }
        return this.trim();
    }
    touch(key) {
        var _a;
        const entry = this.entries.get(key);
        if (!entry) {
            return;
        }
        for (const alias of ((_a = this.urls.get(entry.url)) === null || _a === void 0 ? void 0 : _a.keys.keys()) || []) {
            const aliasEntry = this.entries.get(alias);
            if (aliasEntry) {
                this.entries.delete(alias);
                this.entries.set(alias, aliasEntry);
            }
        }
    }
    delete(key) {
        const entry = this.entries.get(key);
        if (!entry) {
            return;
        }
        this.entries.delete(key);
        const retained = this.urls.get(entry.url);
        if (!retained) {
            return entry;
        }
        retained.keys.delete(key);
        if (!retained.keys.size) {
            this.urls.delete(entry.url);
            this.totalBytes -= retained.size;
        }
        else if (entry.size === retained.size) {
            let nextSize = 0;
            for (const size of retained.keys.values()) {
                nextSize = Math.max(nextSize, size);
            }
            this.totalBytes += nextSize - retained.size;
            retained.size = nextSize;
        }
        return entry;
    }
    clear() {
        this.entries.clear();
        this.urls.clear();
        this.totalBytes = 0;
    }
    trim() {
        const evicted = [];
        while (this.urls.size > this.maxURLs ||
            (this.totalBytes > this.maxBytes && this.urls.size > 1)) {
            const candidate = this.entries.values().next().value;
            if (!candidate)
                break;
            const aliases = [...this.urls.get(candidate.url).keys.keys()];
            for (const key of aliases) {
                const entry = this.delete(key);
                entry && evicted.push(entry);
            }
        }
        return evicted;
    }
}
