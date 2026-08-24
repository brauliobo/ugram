var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import nodeCrypto from 'crypto';
import nodePath from 'path';
import { createRequire } from 'module';
import { indexedDB, IDBKeyRange, IDBFactory } from 'fake-indexeddb';
// Load `ws` by absolute file path so Node's resolver does not honour the
// `browser` export condition (which yields a no-op shim that throws). Vite's
// resolver — which Vitest delegates to — also picks the browser condition.
const nodeRequire = createRequire(import.meta.url);
const wsPackageJson = nodeRequire.resolve('ws/package.json');
const wsAbsPath = nodePath.join(nodePath.dirname(wsPackageJson), 'index.js');
const wsModule = nodeRequire(wsAbsPath);
const NodeWebSocket = (wsModule.WebSocket || wsModule.default || wsModule);
if (typeof NodeWebSocket !== 'function') {
    console.warn('[nodeEnv] failed to load Node ws; got', typeof NodeWebSocket, Object.keys(wsModule || {}));
}
let installed = false;
export function installNodeEnv() {
    if (installed)
        return;
    installed = true;
    ensureSelfAlias();
    installDomShims();
    installCryptoPolyfill();
    installWebSocketPolyfill();
    installIndexedDBPolyfill();
    installCacheStoragePolyfill();
    installBroadcastChannelPolyfill();
    installStoragePolyfill();
}
function installDomShims() {
    const target = globalThis;
    if (typeof target.location === 'undefined') {
        target.location = {
            href: 'https://web.telegram.org/k/',
            origin: 'https://web.telegram.org',
            protocol: 'https:',
            host: 'web.telegram.org',
            hostname: 'web.telegram.org',
            port: '',
            pathname: '/k/',
            search: '',
            hash: ''
        };
    }
    if (typeof target.navigator === 'undefined') {
        target.navigator = {
            userAgent: 'tweb-node-harness/1.0',
            platform: 'Node',
            vendor: '',
            hardwareConcurrency: 4,
            maxTouchPoints: 0,
            onLine: true,
            language: 'en'
        };
    }
    if (typeof target.window === 'undefined') {
        target.window = target;
    }
    if (typeof target.document === 'undefined') {
        target.document = {
            createElement: () => ({ getContext: () => null, toDataURL: () => '' }),
            addEventListener: () => { },
            removeEventListener: () => { }
        };
    }
}
class MemoryStorage {
    constructor() {
        this.store = new Map();
    }
    get length() {
        return this.store.size;
    }
    key(index) {
        var _a;
        return (_a = Array.from(this.store.keys())[index]) !== null && _a !== void 0 ? _a : null;
    }
    getItem(key) {
        return this.store.has(key) ? this.store.get(key) : null;
    }
    setItem(key, value) {
        this.store.set(String(key), String(value));
    }
    removeItem(key) {
        this.store.delete(key);
    }
    clear() {
        this.store.clear();
    }
}
function installStoragePolyfill() {
    const target = globalThis;
    const win = (typeof window !== 'undefined' ? window : undefined);
    const localStorageWorks = (() => {
        try {
            const ls = target.localStorage;
            if (!ls || typeof ls.setItem !== 'function')
                return false;
            ls.setItem('__probe__', '1');
            ls.removeItem('__probe__');
            return true;
        }
        catch (_a) {
            return false;
        }
    })();
    if (!localStorageWorks) {
        const localStorage = new MemoryStorage();
        Object.defineProperty(target, 'localStorage', { configurable: true, value: localStorage });
        if (win && win !== target) {
            Object.defineProperty(win, 'localStorage', { configurable: true, value: localStorage });
        }
    }
    const sessionStorageWorks = (() => {
        try {
            const ss = target.sessionStorage;
            if (!ss || typeof ss.setItem !== 'function')
                return false;
            ss.setItem('__probe__', '1');
            ss.removeItem('__probe__');
            return true;
        }
        catch (_a) {
            return false;
        }
    })();
    if (!sessionStorageWorks) {
        const sessionStorage = new MemoryStorage();
        Object.defineProperty(target, 'sessionStorage', { configurable: true, value: sessionStorage });
        if (win && win !== target) {
            Object.defineProperty(win, 'sessionStorage', { configurable: true, value: sessionStorage });
        }
    }
}
function installCryptoPolyfill() {
    var _a;
    const target = (typeof self !== 'undefined' ? self : globalThis);
    if ((_a = target.crypto) === null || _a === void 0 ? void 0 : _a.subtle)
        return;
    Object.defineProperty(target, 'crypto', {
        configurable: true,
        value: {
            subtle: nodeCrypto.webcrypto.subtle,
            getRandomValues: nodeCrypto.webcrypto.getRandomValues.bind(nodeCrypto.webcrypto)
        }
    });
}
function installWebSocketPolyfill() {
    // jsdom installs a WebSocket impl that delegates to ws/browser.js (a no-op shim
    // that throws); we must overwrite it on every surface that mtproto can reach.
    const win = (typeof window !== 'undefined' ? window : undefined);
    Object.defineProperty(globalThis, 'WebSocket', { configurable: true, value: NodeWebSocket });
    if (win && win !== globalThis) {
        Object.defineProperty(win, 'WebSocket', { configurable: true, value: NodeWebSocket });
    }
}
function installIndexedDBPolyfill() {
    const target = globalThis;
    if (target.indexedDB)
        return;
    target.indexedDB = indexedDB;
    target.IDBKeyRange = IDBKeyRange;
    target.IDBFactory = IDBFactory;
}
function installCacheStoragePolyfill() {
    const target = globalThis;
    if (target.caches)
        return;
    const noopCache = {
        keys: () => __awaiter(this, void 0, void 0, function* () { return []; }),
        match: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
        matchAll: () => __awaiter(this, void 0, void 0, function* () { return []; }),
        add: () => __awaiter(this, void 0, void 0, function* () { }),
        addAll: () => __awaiter(this, void 0, void 0, function* () { }),
        put: () => __awaiter(this, void 0, void 0, function* () { }),
        delete: () => __awaiter(this, void 0, void 0, function* () { return false; })
    };
    const noopCacheStorage = {
        open: () => __awaiter(this, void 0, void 0, function* () { return noopCache; }),
        has: () => __awaiter(this, void 0, void 0, function* () { return false; }),
        keys: () => __awaiter(this, void 0, void 0, function* () { return []; }),
        match: () => __awaiter(this, void 0, void 0, function* () { return undefined; }),
        delete: () => __awaiter(this, void 0, void 0, function* () { return false; })
    };
    target.caches = noopCacheStorage;
}
function installBroadcastChannelPolyfill() {
    const target = globalThis;
    if (target.BroadcastChannel)
        return;
    class NoopBroadcastChannel {
        constructor(name) {
            this.onmessage = null;
            this.onmessageerror = null;
            this.name = name;
        }
        postMessage(_message) { }
        close() { }
        addEventListener(_type, _listener) { }
        removeEventListener(_type, _listener) { }
        dispatchEvent(_event) {
            return true;
        }
    }
    target.BroadcastChannel = NoopBroadcastChannel;
}
function ensureSelfAlias() {
    const target = globalThis;
    if (typeof target.self === 'undefined') {
        target.self = globalThis;
    }
}
