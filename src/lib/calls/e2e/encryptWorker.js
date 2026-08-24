/*
 * Web Worker that owns the E2eCall instance for one conference call.
 *
 * - Holds the long-lived Ed25519 private key + the derived shared keys, so
 *   they never traverse the postMessage boundary in any form the main thread
 *   could exfiltrate.
 * - Handles RPC requests via the protocol in `encryptWorkerProtocol.ts`.
 * - Emits asynchronous `status` events after every mutation so the host
 *   doesn't need to poll.
 * - (5d, deferred) Will also serve as the `RTCRtpScriptTransform` worker:
 *   the host attaches `new RTCRtpScriptTransform(worker, {direction, ...})`
 *   to each RTPSender/RTPReceiver, and this worker's `onrtctransform`
 *   handler pumps frames through `call.encrypt` / `call.decrypt`.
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
import { appendAudioTrailer, stripAudioTrailer } from './audioTrailer';
import { E2eCall } from './call';
import { ensureCryptoReady } from './crypto';
import { PrivateKey } from './keys';
let call;
let privateKey;
// ===== Plumbing =====
function post(msg) {
    self.postMessage(msg);
}
function emit(event) {
    post({ kind: 'event', event });
}
function snapshot() {
    var _a, _b;
    if (!call) {
        throw new Error('Call not initialized');
    }
    return {
        height: call.getHeight(),
        groupState: call.getGroupState(),
        lastBlockHash: call.getLastBlockHash(),
        verification: call.getVerificationState(),
        failed: (_b = (_a = call.getStatus()) === null || _a === void 0 ? void 0 : _a.message) !== null && _b !== void 0 ? _b : null
    };
}
// Wrap any handler so unhandled errors come back as `err` responses instead
// of crashing the worker.
function handle(req) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a;
        switch (req.kind) {
            case 'createZeroBlock': {
                const sk = PrivateKey.fromSeed(req.args.privateSeed);
                try {
                    return yield E2eCall.createZeroBlock(sk, req.args.groupState);
                }
                finally {
                    sk.destroy();
                }
            }
            case 'createSelfAddBlock': {
                const sk = PrivateKey.fromSeed(req.args.privateSeed);
                try {
                    return yield E2eCall.createSelfAddBlock(sk, req.args.previousBlockServer, req.args.self);
                }
                finally {
                    sk.destroy();
                }
            }
            case 'init': {
                if (call) {
                    throw new Error('init: already initialized');
                }
                // Keep a long-lived PrivateKey for the duration of the call.
                privateKey = PrivateKey.fromSeed(req.args.privateSeed);
                call = yield E2eCall.create(req.args.userId, privateKey, req.args.lastBlockServer);
                const snap = snapshot();
                emit({ kind: 'status', status: snap });
                // Initial verification round always queues a commit broadcast.
                emit({ kind: 'pendingOutbound' });
                return snap;
            }
            case 'applyBlock': {
                if (!call)
                    throw new Error('applyBlock: not initialized');
                try {
                    yield call.applyBlockBytes(req.args.serverBlock);
                }
                catch (e) {
                    emit({ kind: 'callFailed', message: e.message });
                    throw e;
                }
                const snap = snapshot();
                emit({ kind: 'status', status: snap });
                emit({ kind: 'pendingOutbound' });
                return snap;
            }
            case 'buildChangeStateBlock': {
                if (!call)
                    throw new Error('buildChangeStateBlock: not initialized');
                return call.buildChangeStateBlock(req.args.newGroupState);
            }
            case 'pullOutbound': {
                if (!call)
                    throw new Error('pullOutbound: not initialized');
                return call.pullOutbound();
            }
            case 'receiveInbound': {
                if (!call)
                    throw new Error('receiveInbound: not initialized');
                yield call.receiveInbound(req.args.serverMessage);
                const snap = snapshot();
                emit({ kind: 'status', status: snap });
                // Reveals queue up here; tell host to drain.
                emit({ kind: 'pendingOutbound' });
                return snap;
            }
            case 'getStatus':
                return snapshot();
            case 'setSsrcUsers': {
                ssrcToUser.clear();
                for (const [ssrc, userId] of req.args.entries) {
                    ssrcToUser.set(ssrc >>> 0, userId);
                }
                // Re-arm recv diagnostics: drop now-mapped SSRCs from the unmapped
                // counter (so a future un-mapping reports again) and reset decrypt-error
                // counters for the new key epoch.
                for (const ssrc of [...unmappedFrames.keys()]) {
                    if (ssrcToUser.has(ssrc))
                        unmappedFrames.delete(ssrc);
                }
                decryptErrFrames.clear();
                return undefined;
            }
            case 'getDebug': {
                // Gated: in production (E2E_DEBUG=false) never expose the ssrc→user_id
                // map, per-frame counters, or loop state — return an empty snapshot.
                if (!E2E_DEBUG) {
                    return {
                        recv: { seen: 0, noMeta: 0, noSsrc: 0, unmapped: 0, decryptOk: 0, decryptErr: 0, lastSsrc: 0, lastErr: '' },
                        send: { seen: 0, ok: 0, err: 0, lastErr: '' },
                        mapSize: 0,
                        mapEntries: [],
                        rtcInstalledAt: undefined,
                        rtcTransformEvents: 0,
                        hasOnRtcTransform: typeof self.onrtctransform === 'function',
                        loops: {}
                    };
                }
                const w = self;
                return {
                    recv: Object.assign({}, __recvDebug),
                    send: Object.assign({}, __sendDebug),
                    mapSize: ssrcToUser.size,
                    mapEntries: Array.from(ssrcToUser.entries()).map(([s, u]) => [s, u.toString()]),
                    rtcInstalledAt: w.__rtcInstalled,
                    rtcTransformEvents: (_a = w.__rtcEvents) !== null && _a !== void 0 ? _a : 0,
                    hasOnRtcTransform: typeof self.onrtctransform === 'function',
                    loops: w.__loopState ? Object.fromEntries(Object.entries(w.__loopState)) : {}
                };
            }
            case 'destroy': {
                privateKey === null || privateKey === void 0 ? void 0 : privateKey.destroy();
                privateKey = undefined;
                call = undefined;
                ssrcToUser.clear();
                return undefined;
            }
        }
    });
}
// SSRC → user_id mapping used by the recv script transform. Maintained by
// the host via `setSsrcUsers` RPC every time the SFU signals participant
// changes. Empty by default — a recv frame with an unknown SSRC is dropped.
const ssrcToUser = new Map();
// Per-SSRC counts of frames we couldn't turn into plaintext, driving the
// `recvDiag` breadcrumb (see WorkerEvent): emit once on first sighting, then
// once more with `sustained:true` after RECV_DIAG_SUSTAINED_FRAMES — so a
// transient at-join blip (frames arriving a beat before setSsrcUsers) is
// distinguishable from a stuck stream (the "seen but not heard" bug). Re-armed
// in setSsrcUsers when an SSRC becomes mapped / on a successful decrypt. Cheap:
// only touched on the (rare in a healthy call) failure branches.
// 150 frames ≈ 3s of 50fps Opus / ~5s of 30fps VP8 — comfortably past transient.
const RECV_DIAG_SUSTAINED_FRAMES = 150;
const unmappedFrames = new Map();
const decryptErrFrames = new Map();
self.addEventListener('message', (ev) => {
    const req = ev.data;
    const handlePromise = ensureCryptoReady().then(() => handle(req));
    handlePromise.then((result) => post({ kind: 'ok', id: req.id, result }), (err) => post({ kind: 'err', id: req.id, message: err.message || String(err) }));
});
function isEncodedFrame(value) {
    return !!value && typeof value === 'object' && 'data' in value;
}
// Copy a Uint8Array view's bytes into a fresh ArrayBuffer (so we never assign
// a SharedArrayBuffer-backed view to `frame.data`, and never alias the input).
function toFreshArrayBuffer(bytes) {
    const buf = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buf).set(bytes);
    return buf;
}
// VP8 plaintext prefix — port of libtgcalls calculateVp8FramePlaintextHeaderSize
// (GroupInstanceCustomImpl.cpp). The SFU and the receiving decoder must see the
// VP8 payload header in the clear: a key frame (P bit == 0) keeps 10 bytes (the
// full uncompressed VP8 header incl. dimensions), a delta frame keeps 1 byte.
// Telegram conferences negotiate VP8 only (verified live against an iOS peer);
// H264's NAL-start-code-rewrite path is not implemented here.
function vp8PlaintextPrefixLength(frame) {
    if (frame.length === 0)
        return 0;
    const isKeyFrame = (frame[0] & 0x01) === 0; // VP8 payload header P bit: 0 = key frame
    return Math.min(isKeyFrame ? 10 : 1, frame.length);
}
function processSend(opts, frame) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        __sendDebug.seen++;
        if (!call)
            return undefined;
        try {
            const input = new Uint8Array(frame.data);
            const kind = (_a = opts.kind) !== null && _a !== void 0 ? _a : 'audio';
            // Audio: append the 2-byte level/flag trailer to the plaintext before
            // encryption. Video (VP8): leave the codec header unencrypted via a
            // per-frame plaintext prefix so the SFU + peer decoder can parse the frame.
            // Encrypting the whole video frame (prefix 0) was exactly why outbound
            // video was undecodable at the peer while audio + inbound video worked.
            const plain = kind === 'audio' ? appendAudioTrailer(input) : input;
            const unencryptedPrefixLength = kind === 'audio' ?
                ((_b = opts.unencryptedPrefixLength) !== null && _b !== void 0 ? _b : 0) :
                vp8PlaintextPrefixLength(input);
            const encrypted = yield call.encrypt(opts.channelId, plain, unencryptedPrefixLength);
            frame.data = toFreshArrayBuffer(encrypted);
            __sendDebug.ok++;
            return frame;
        }
        catch (err) {
            __sendDebug.err++;
            __sendDebug.lastErr = ((_c = err === null || err === void 0 ? void 0 : err.message) === null || _c === void 0 ? void 0 : _c.slice(0, 80)) || '';
            return undefined;
        }
    });
}
// E2E frame-pipeline bring-up diagnostics, gated by E2E_DEBUG. In production
// (false) the worker exposes NOTHING about the call: the getDebug RPC returns
// empties and self.__e2eDebug — a live handle onto the ssrc→user_id map — is
// not installed. Flip to true to surface counters + the map while diagnosing.
// The per-frame counters below are negligible integer bookkeeping and simply
// go unread when diagnostics are off.
const E2E_DEBUG = false;
const __recvDebug = { seen: 0, noMeta: 0, noSsrc: 0, unmapped: 0, decryptOk: 0, decryptErr: 0, lastSsrc: 0, lastErr: '' };
const __sendDebug = { seen: 0, ok: 0, err: 0, lastErr: '' };
if (E2E_DEBUG) {
    self.__e2eDebug = { recv: __recvDebug, send: __sendDebug, mapSize: () => ssrcToUser.size };
}
function processRecv(opts, frame) {
    return __awaiter(this, void 0, void 0, function* () {
        var _a, _b, _c;
        __recvDebug.seen++;
        if (!call)
            return frame;
        const meta = (_a = frame.getMetadata) === null || _a === void 0 ? void 0 : _a.call(frame);
        if (!meta) {
            __recvDebug.noMeta++;
            return frame;
        }
        const ssrc = meta === null || meta === void 0 ? void 0 : meta.synchronizationSource;
        if (ssrc === undefined) {
            __recvDebug.noSsrc++;
            return frame;
        }
        __recvDebug.lastSsrc = ssrc >>> 0;
        const fromUserId = ssrcToUser.get(ssrc >>> 0);
        if (fromUserId === undefined) {
            __recvDebug.unmapped++;
            const key = ssrc >>> 0;
            const n = (unmappedFrames.get(key) || 0) + 1;
            unmappedFrames.set(key, n);
            if (n === 1)
                emit({ kind: 'recvDiag', ssrc: key, reason: 'unmapped' });
            else if (n === RECV_DIAG_SUSTAINED_FRAMES)
                emit({ kind: 'recvDiag', ssrc: key, reason: 'unmapped', sustained: true });
            return frame;
        }
        try {
            const encrypted = new Uint8Array(frame.data);
            let decrypted = yield call.decrypt(fromUserId, opts.channelId, encrypted);
            const kind = (_b = opts.kind) !== null && _b !== void 0 ? _b : 'audio';
            if (kind === 'audio') {
                decrypted = stripAudioTrailer(decrypted);
            }
            frame.data = toFreshArrayBuffer(decrypted);
            __recvDebug.decryptOk++;
            // Recovered — let a later error on this SSRC report afresh.
            if (decryptErrFrames.size)
                decryptErrFrames.delete(ssrc >>> 0);
            return frame;
        }
        catch (err) {
            __recvDebug.decryptErr++;
            __recvDebug.lastErr = ((_c = err === null || err === void 0 ? void 0 : err.message) === null || _c === void 0 ? void 0 : _c.slice(0, 80)) || '';
            const key = ssrc >>> 0;
            const n = (decryptErrFrames.get(key) || 0) + 1;
            decryptErrFrames.set(key, n);
            if (n === 1)
                emit({ kind: 'recvDiag', ssrc: key, reason: 'decryptErr', message: __recvDebug.lastErr });
            else if (n === RECV_DIAG_SUSTAINED_FRAMES)
                emit({ kind: 'recvDiag', ssrc: key, reason: 'decryptErr', sustained: true, message: __recvDebug.lastErr });
            return frame;
        }
    });
}
// Always install `onrtctransform`. The feature-detection `'onrtctransform' in
// self` guard was wrong: in Chrome the property only exists AFTER the event
// type has been observed, so the guard silently skipped installation and
// frames never flowed through the transform.
self.__rtcInstalled = Date.now();
self.onrtctransform = (event) => {
    var _a, _b;
    self.__rtcEvents = ((_a = self.__rtcEvents) !== null && _a !== void 0 ? _a : 0) + 1;
    const transformer = event.transformer;
    const options = transformer.options;
    const handler = options.direction === 'send' ? processSend : processRecv;
    const w = self;
    w.__loopState = (_b = w.__loopState) !== null && _b !== void 0 ? _b : {};
    const loopKey = `${options.direction}-${options.channelId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    w.__loopState[loopKey] = { state: 'starting' };
    // Use the pipeThrough(TransformStream)→pipeTo pattern. Spec-recommended
    // for RTCRtpScriptTransform and used by W3C reference samples — Chrome's
    // recv-side pump consistently halted at ~6 frames with the manual
    // reader/writer pattern, even with no-op handlers. The TransformStream
    // form lets Chrome wire its own backpressure correctly to the decoder.
    w.__loopState[loopKey] = { state: 'loop-entered' };
    const xform = new TransformStream({
        transform(frame, controller) {
            return __awaiter(this, void 0, void 0, function* () {
                if (!isEncodedFrame(frame)) {
                    controller.enqueue(frame);
                    return;
                }
                try {
                    const out = yield handler(options, frame);
                    if (out) {
                        controller.enqueue(out);
                    }
                    // else: drop frame
                }
                catch (err) {
                    w.__loopState[loopKey] = { state: 'transform-threw', err: err.message };
                }
            });
        }
    });
    transformer.readable.pipeThrough(xform).pipeTo(transformer.writable).catch((err) => {
        w.__loopState[loopKey] = { state: 'pipe-failed', err: err === null || err === void 0 ? void 0 : err.message };
    });
};
