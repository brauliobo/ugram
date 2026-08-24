/*
 * Main-thread proxy to an `encryptWorker.ts` instance. One host per call.
 *
 * Lifecycle:
 *   - `new EncryptWorkerHost()`           — spawns the worker.
 *   - `host.init(...)` / `host.applyBlock(...)` / etc. — typed RPC.
 *   - `host.on('status', cb)`             — subscribe to async events.
 *   - `host.terminate()`                  — clean shutdown.
 *
 * The host never sees the call's private key bytes after handing the seed
 * over to the worker — keep that property as the worker integration matures.
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import EventListenerBase from '@helpers/eventListenerBase';
// Vite's `?worker` suffix bundles encryptWorker.ts into a CLASSIC worker
// (IIFE). RTCRtpScriptTransform delivery to receivers (recv direction) is
// flaky in Chrome with module workers — Chrome 146 pumped only ~6 frames
// before silently stopping under our SFU's setup, even with a no-op
// passthrough handler. The W3C reference samples + production WebRTC apps
// use classic workers, so we switch to that path.
import EncryptWorker from './encryptWorker.js?worker';
export class EncryptWorkerHost extends EventListenerBase {
    constructor() {
        super(false);
        this.pending = new Map();
        this.nextId = 1;
        this.destroyed = false;
        this.onMessage = (ev) => {
            const msg = ev.data;
            if (msg.kind === 'event') {
                // @ts-ignore - dispatchEvent's signature is too strict for our union.
                this.dispatchEvent(msg.event.kind, msg.event);
                return;
            }
            const pending = this.pending.get(msg.id);
            if (!pending)
                return;
            this.pending.delete(msg.id);
            if (msg.kind === 'ok')
                pending.resolve(msg.result);
            else
                pending.reject(new Error(msg.message));
        };
        this.onError = (ev) => {
            for (const { reject } of this.pending.values()) {
                reject(new Error(ev.message || 'Worker error'));
            }
            this.pending.clear();
        };
        // Classic (IIFE) worker via Vite's `?worker` suffix. See the comment on
        // the import for why module workers were ditched.
        this.worker = new EncryptWorker({ name: 'tde2e-encrypt' });
        this.worker.addEventListener('message', this.onMessage);
        this.worker.addEventListener('error', this.onError);
    }
    // ===== RPC methods =====
    //
    // One method per HostRequest kind. The TS signature mirrors the protocol's
    // `args` shape and the response type comes from `RequestResultMap`.
    createZeroBlock(args) {
        return this.invoke('createZeroBlock', args);
    }
    createSelfAddBlock(args) {
        return this.invoke('createSelfAddBlock', args);
    }
    init(args) {
        return this.invoke('init', args);
    }
    applyBlock(args) {
        return this.invoke('applyBlock', args);
    }
    buildChangeStateBlock(args) {
        return this.invoke('buildChangeStateBlock', args);
    }
    pullOutbound() {
        return this.invoke('pullOutbound');
    }
    receiveInbound(args) {
        return this.invoke('receiveInbound', args);
    }
    getStatus() {
        return this.invoke('getStatus');
    }
    // Send `destroy` to the worker (wiping the key) then terminate it.
    terminate() {
        const _super = Object.create(null, {
            cleanup: { get: () => super.cleanup }
        });
        return __awaiter(this, void 0, void 0, function* () {
            if (this.destroyed)
                return;
            this.destroyed = true;
            try {
                yield this.invoke('destroy');
            }
            catch (_a) {
                // Best-effort — even if the destroy RPC fails, we still terminate.
            }
            this.worker.removeEventListener('message', this.onMessage);
            this.worker.removeEventListener('error', this.onError);
            this.worker.terminate();
            for (const { reject } of this.pending.values()) {
                reject(new Error('Worker terminated'));
            }
            this.pending.clear();
            _super.cleanup.call(this);
        });
    }
    // Construct an `RTCRtpScriptTransform` attached to this worker. The caller
    // assigns the returned transform to an `RTCRtpSender.transform` (for the
    // 'send' direction) or `RTCRtpReceiver.transform` ('recv') — see Phase 5d
    // notes in encryptWorker.ts.
    //
    // - `channelId` is the e2e logical stream id (0-1023). Pick a stable value
    //   per (sender, media kind) — see notes/call.md.
    // - `unencryptedPrefixLength` keeps the leading N codec bytes in the clear
    //   (still authenticated). Defaults to 0; set to a small value (e.g. 1)
    //   for VP8 picture-descriptor visibility to the SFU.
    // - `kind` controls the libtgcalls audio-frame trailer (mandatory on Opus
    //   for the official client to accept our frames). Pass the actual
    //   `track.kind` of the sender/receiver. Defaults to 'audio' if omitted.
    // - 'recv' transforms dispatch per-frame: each encoded frame's
    //   `synchronizationSource` is looked up in the worker's SSRC → user_id
    //   table (populated via `setSsrcUsers`) to choose the verification key.
    //   No per-receiver `fromUserId` is needed — the same transform handles
    //   every SFU-multiplexed sender on its mid.
    newRtcScriptTransform(options) {
        // RTCRtpScriptTransform may not be in older TS DOM libs; access via
        // globalThis to avoid build-target issues.
        const Ctor = globalThis.RTCRtpScriptTransform;
        if (!Ctor)
            throw new Error('RTCRtpScriptTransform is not supported in this browser');
        return new Ctor(this.worker, options);
    }
    // Push the SSRC → user_id table to the worker. Call whenever the SFU
    // participant set changes — the recv transform consults this on every
    // inbound frame. Unknown SSRCs are dropped silently.
    setSsrcUsers(entries) {
        return this.invoke('setSsrcUsers', { entries });
    }
    getDebug() {
        return this.invoke('getDebug');
    }
    // ===== Internal =====
    invoke(kind, args) {
        if (this.destroyed) {
            return Promise.reject(new Error('EncryptWorkerHost: terminated'));
        }
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            this.pending.set(id, {
                resolve: (v) => resolve(v),
                reject
            });
            const req = Object.assign({ kind, id }, (args !== undefined ? { args } : {}));
            this.worker.postMessage(req);
        });
    }
}
