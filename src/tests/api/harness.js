var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { installNodeEnv } from './nodeEnv';
import { registerInlineCrypto } from './inlineCrypto';
export function createTestClient(opts) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        const debug = process.env.TG_API_DEBUG === '1';
        const t0 = Date.now();
        const step = (msg) => debug && console.log(`[harness +${Date.now() - t0}ms] ${msg}`);
        step('installNodeEnv');
        installNodeEnv();
        step('import @config/modes');
        const Modes = (yield import('@config/modes')).default;
        if (opts.testDc) {
            Modes.test = true;
        }
        step('import @config/app');
        const App = (yield import('@config/app')).default;
        if (!Number.isFinite(App.id) || !App.hash) {
            throw new Error('createTestClient: VITE_API_ID / VITE_API_HASH are not set. Define them in .env.local before running api tests.');
        }
        const accountNumber = ((_a = opts.accountNumber) !== null && _a !== void 0 ? _a : 1);
        step('polyfills + DeferredIsUsingPasscode');
        yield import('@lib/polyfill');
        yield import('@helpers/peerIdPolyfill');
        const DeferredIsUsingPasscode = (yield import('@lib/passcode/deferredIsUsingPasscode')).default;
        DeferredIsUsingPasscode.resolveDeferred(false);
        step('seedLocalStorage');
        yield seedLocalStorage(accountNumber, opts.seed);
        step('registerInlineCrypto');
        registerInlineCrypto();
        step('setEnvironment (stub)');
        const { setEnvironment } = yield import('@environment/utils');
        setEnvironment(buildNodeEnvironmentStub());
        step('init MTProtoMessagePort singleton');
        const MTProtoMessagePort = (yield import('@lib/mainWorker/mainMessagePort')).default;
        new MTProtoMessagePort(false);
        step('import managers');
        const AppStateManager = (yield import('@appManagers/appStateManager')).default;
        const { AppStoragesManager } = yield import('@appManagers/appStoragesManager');
        const createManagers = (yield import('@appManagers/createManagers')).default;
        step('new AppStateManager');
        const stateManager = new AppStateManager(accountNumber);
        stateManager.userId = opts.seed.userId;
        const { STATE_INIT } = yield import('@config/state');
        // worker normally hydrates this from the main thread; in node we seed defaults
        stateManager.state = JSON.parse(JSON.stringify(STATE_INIT));
        stateManager.resetStoragesPromise.resolve({
            storages: new Map(),
            refetch: false,
            callback: () => __awaiter(this, void 0, void 0, function* () { })
        });
        step('new AppStoragesManager');
        const appStoragesManager = new AppStoragesManager(accountNumber, stateManager.resetStoragesPromise);
        step('appStoragesManager.loadStorages');
        yield appStoragesManager.loadStorages();
        step('createManagers');
        const managers = yield createManagers(appStoragesManager, stateManager, accountNumber, opts.seed.userId);
        step('createTestClient done');
        return {
            managers,
            apiManager: managers.apiManager,
            dispose() {
                // best-effort cleanup; networker timers will clear when the process exits
            }
        };
    });
}
function buildNodeEnvironmentStub() {
    return {
        IS_APPLE: false,
        IS_APPLE_MOBILE: false,
        IS_APPLE_MX: false,
        IS_ANDROID: false,
        IS_CHROMIUM: false,
        IS_CHROMIUM_92_OR_OLDER: false,
        CHROMIUM_VERSION: 0,
        IS_SAFARI: false,
        IS_FIREFOX: false,
        IS_MOBILE: false,
        IS_MOBILE_SAFARI: false,
        USER_AGENT: 'tweb-node-harness/1.0',
        IS_CALL_SUPPORTED: false,
        IS_CANVAS_FILTER_SUPPORTED: false,
        IS_EMOJI_SUPPORTED: true,
        IS_GEOLOCATION_SUPPORTED: false,
        IS_GROUP_CALL_SUPPORTED: false,
        IS_PARALLAX_SUPPORTED: false,
        IS_SCREEN_SHARING_SUPPORTED: false,
        IS_TOUCH_SUPPORTED: false,
        IS_VIBRATE_SUPPORTED: false,
        IS_OPUS_SUPPORTED: false,
        IS_SHARED_WORKER_SUPPORTED: false,
        IS_WEBP_SUPPORTED: false,
        IS_WEBM_SUPPORTED: false,
        IS_WEBRTC_SUPPORTED: false,
        IS_LIVE_STREAM_SUPPORTED: false,
        IS_VIDEO_SUPPORTED: false,
        IS_H264_SUPPORTED: false,
        IS_H265_SUPPORTED: false,
        IMAGE_MIME_TYPES_SUPPORTED: new Set(),
        MEDIA_MIME_TYPES_SUPPORTED: new Set(),
        VIDEO_MIME_TYPES_SUPPORTED: new Set()
    };
}
function seedLocalStorage(accountNumber, seed) {
    return __awaiter(this, void 0, void 0, function* () {
        const sessionStorage = (yield import('@lib/sessionStorage')).default;
        const accountKey = `account${accountNumber}`;
        const accountData = {
            userId: seed.userId,
            dcId: seed.dcId
        };
        for (const dcIdStr in seed.authKeys) {
            const dcId = Number(dcIdStr);
            const entry = seed.authKeys[dcId];
            if (!entry)
                continue;
            accountData[`dc${dcId}_auth_key`] = entry.key;
            accountData[`dc${dcId}_server_salt`] = entry.salt;
            if (dcId === seed.dcId && entry.fingerprint) {
                accountData.auth_key_fingerprint = entry.fingerprint;
            }
        }
        if (!accountData.auth_key_fingerprint) {
            const baseEntry = seed.authKeys[seed.dcId];
            if (baseEntry === null || baseEntry === void 0 ? void 0 : baseEntry.key) {
                accountData.auth_key_fingerprint = baseEntry.key.slice(0, 8);
            }
        }
        yield sessionStorage.set({ [accountKey]: accountData });
        if (accountNumber === 1) {
            const legacy = {};
            for (const dcIdStr in seed.authKeys) {
                const dcId = Number(dcIdStr);
                const entry = seed.authKeys[dcId];
                if (!entry)
                    continue;
                legacy[`dc${dcId}_auth_key`] = entry.key;
                legacy[`dc${dcId}_server_salt`] = entry.salt;
            }
            legacy.dc = seed.dcId;
            legacy.user_auth = { date: Math.floor(Date.now() / 1000), id: seed.userId, dcID: seed.dcId };
            if (accountData.auth_key_fingerprint) {
                legacy.auth_key_fingerprint = accountData.auth_key_fingerprint;
            }
            yield sessionStorage.set(legacy);
        }
        if (seed.timeOffset !== undefined) {
            yield sessionStorage.set({ server_time_offset: seed.timeOffset });
        }
    });
}
