import { isObjectURL } from '@helpers/objectUrlUtils';
import ObjectUrlCacheBudget from '@lib/mainWorker/objectUrlCacheBudget';
import Modes from '@config/modes';
// * A URL that lost its last owner and pin is revoked only after a grace
// * period: a tab may still hold the string (mid-delivery or mid-render).
export const OBJECT_URL_GRACE_TTL = 30e3;
export const OBJECT_URL_GRACE_BYTES_LIMIT = 128 * 1024 * 1024;
export const OBJECT_URL_GRACE_LIMIT = 1024;
export class ObjectUrlRegistry {
    constructor(urlApi = URL, graceTTL = OBJECT_URL_GRACE_TTL) {
        this.urlApi = urlApi;
        this.graceTTL = graceTTL;
        this.entries = new Map();
        this.activeSources = new Set();
        this.graceBudget = new ObjectUrlCacheBudget(OBJECT_URL_GRACE_LIMIT, OBJECT_URL_GRACE_BYTES_LIMIT);
        this.pinsBySource = new Map();
        this.urlByOwner = new Map();
    }
    createShared(blob, owner) {
        const url = this.urlApi.createObjectURL(blob);
        this.setSharedOwnerURL(owner, url, blob.size);
        return url;
    }
    setSharedOwnerURL(owner, url, size = 0) {
        const previousUrl = this.urlByOwner.get(owner);
        if (previousUrl === url) {
            const entry = this.entries.get(url);
            if (entry) {
                entry.size = Math.max(entry.size, size);
            }
            return;
        }
        if (isObjectURL(url)) {
            let entry = this.entries.get(url);
            if (!entry) {
                this.entries.set(url, entry = { owners: new Set(), pins: 0, size });
            }
            entry.size = Math.max(entry.size, size);
            entry.owners.add(owner);
            this.cancelGrace(url, entry);
            this.urlByOwner.set(owner, url);
        }
        else {
            this.urlByOwner.delete(owner);
        }
        if (previousUrl) {
            this.removeOwner(previousUrl, owner);
        }
    }
    getSharedOwnerURL(owner) {
        return this.urlByOwner.get(owner);
    }
    getURLSize(url) {
        var _a;
        return (_a = this.entries.get(url)) === null || _a === void 0 ? void 0 : _a.size;
    }
    hasOwners(url) {
        var _a;
        return !!((_a = this.entries.get(url)) === null || _a === void 0 ? void 0 : _a.owners.size);
    }
    releaseSharedOwnerURL(owner) {
        const url = this.urlByOwner.get(owner);
        if (!url) {
            return false;
        }
        this.urlByOwner.delete(owner);
        this.removeOwner(url, owner);
        return true;
    }
    registerSource(source) {
        this.activeSources.add(source);
    }
    updateObjectURLPins(updates, source) {
        if (!this.activeSources.has(source)) {
            return;
        }
        for (const { url, active } of updates) {
            if (active) {
                this.pin(source, url);
            }
            else {
                this.unpin(source, url);
            }
        }
    }
    releaseSource(source) {
        this.activeSources.delete(source);
        const pins = this.pinsBySource.get(source);
        if (!pins) {
            return;
        }
        this.pinsBySource.delete(source);
        for (const [url, count] of pins) {
            const entry = this.entries.get(url);
            if (entry) {
                entry.pins = Math.max(0, entry.pins - count);
                this.scheduleGraceIfUnused(url, entry);
            }
        }
    }
    dispose() {
        for (const url of [...this.entries.keys()]) {
            this.revoke(url);
        }
        this.urlByOwner.clear();
        this.activeSources.clear();
        this.graceBudget.clear();
        this.pinsBySource.clear();
    }
    pin(source, url) {
        var _a;
        const entry = this.entries.get(url);
        if (!entry) {
            return;
        }
        const pins = (_a = this.pinsBySource.get(source)) !== null && _a !== void 0 ? _a : new Map();
        pins.set(url, (pins.get(url) || 0) + 1);
        this.pinsBySource.set(source, pins);
        entry.pins++;
        this.cancelGrace(url, entry);
    }
    unpin(source, url) {
        const pins = this.pinsBySource.get(source);
        const count = pins === null || pins === void 0 ? void 0 : pins.get(url);
        if (!count) {
            return;
        }
        if (count === 1) {
            pins.delete(url);
            if (!pins.size) {
                this.pinsBySource.delete(source);
            }
        }
        else {
            pins.set(url, count - 1);
        }
        const entry = this.entries.get(url);
        if (entry) {
            entry.pins = Math.max(0, entry.pins - 1);
            this.scheduleGraceIfUnused(url, entry);
        }
    }
    removeOwner(url, owner) {
        const entry = this.entries.get(url);
        if (!entry) {
            return;
        }
        entry.owners.delete(owner);
        this.scheduleGraceIfUnused(url, entry);
    }
    scheduleGraceIfUnused(url, entry) {
        // * the kill switch stops here: no grace timer means nothing is ever
        // * revoked, neither by TTL nor by grace-budget overflow
        if (Modes.noObjectUrlRevoke) {
            return;
        }
        if (entry.owners.size || entry.pins || entry.graceTimer !== undefined) {
            return;
        }
        entry.graceTimer = setTimeout(() => this.revoke(url), this.graceTTL);
        const evicted = this.graceBudget.set(url, url, entry.size);
        for (const { key } of evicted) {
            if (key !== url) {
                this.revoke(key);
            }
        }
    }
    cancelGrace(url, entry) {
        if (entry.graceTimer !== undefined) {
            clearTimeout(entry.graceTimer);
            entry.graceTimer = undefined;
            this.graceBudget.delete(url);
        }
    }
    revoke(url) {
        const entry = this.entries.get(url);
        if (!entry) {
            return;
        }
        this.entries.delete(url);
        this.cancelGrace(url, entry);
        for (const owner of entry.owners) {
            if (this.urlByOwner.get(owner) === url) {
                this.urlByOwner.delete(owner);
            }
        }
        this.urlApi.revokeObjectURL(url);
    }
}
const objectUrlRegistry = new ObjectUrlRegistry();
export default objectUrlRegistry;
