var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import ctx from '@environment/ctx';
import IS_IMAGE_BITMAP_SUPPORTED from '@environment/imageBitmapSupport';
import readBlobAsText from '@helpers/blob/readBlobAsText';
import applyColorOnContext, { paintFrameTinted } from '@helpers/canvas/applyColorOnContext';
import listenMessagePort from '@helpers/listenMessagePort';
import makeError from '@helpers/makeError';
import safeAssign from '@helpers/object/safeAssign';
import lottieMessagePort from '@lib/lottie/lottieMessagePort';
import loadTLottieWasm from '@lib/lottie/tlottieWasm';
import SuperMessagePort from '@lib/superMessagePort';
const framesCacheByName = new Map();
const compositorPorts = new Map(); // tab source port -> compositor decode port
const suspendedPorts = new Set(); // tabs that are hidden - their free-run clocks are stopped
export class TLottieItem {
    constructor(reqId, width, height, wasmUrl, raw /* ,
    private canvas: OffscreenCanvas */) {
        this.reqId = reqId;
        this.width = width;
        this.height = height;
        this.wasmUrl = wasmUrl;
        this.raw = raw;
        this.freeRunTick = () => __awaiter(this, void 0, void 0, function* () {
            const freeRun = this.freeRun;
            if (!freeRun || this.dead) {
                return;
            }
            freeRun.timeout = undefined;
            // mirrors mainLoopForwards/mainLoopBackwards: loop wraps at the bound, play-once
            // parks on it and ends - exactly the command-mode onLap trigger (curFrame unchanged
            // across the step while the next step would still overrun the bound)
            const { curFrame, skipDelta, direction, minFrame, maxFrame, loop } = freeRun;
            const forwards = direction === 1;
            const frame = forwards ?
                ((curFrame + skipDelta) > maxFrame ? (loop ? minFrame : maxFrame) : curFrame + skipDelta) :
                ((curFrame - skipDelta) < minFrame ? (loop ? maxFrame : minFrame) : curFrame - skipDelta);
            freeRun.curFrame = frame;
            const ended = !loop && curFrame === frame &&
                (forwards ? (frame + skipDelta) > maxFrame : (frame - skipDelta) < minFrame);
            try {
                yield this.renderOffscreen(frame); // posts to the compositor itself when compositorDelivery
                if (this.dead || this.freeRun !== freeRun || this.freeRunSuspended) {
                    return;
                }
                this.presentFrame(); // no-op for emoji items (zero contexts) and when the staged frame was transferred
            }
            catch (err) {
                // any throw here (render OR present) must not kill the clock silently - hand
                // the player back to the UI so it downgrades to command mode and logs the cause
                this.stopFreeRun('error');
                if (!this.dead) {
                    lottieMessagePort.invokeVoid('freeRunStopped', {
                        reqId: this.reqId,
                        curFrame: freeRun.curFrame,
                        error: String((err === null || err === void 0 ? void 0 : err.message) || err)
                    }, this.port);
                }
                return;
            }
            if (ended) {
                // play-once finished on `frame` (now painted) - stop the worker clock and hand
                // the final frame to the UI so it settles into the paused end-of-play state
                this.stopFreeRun('ended');
                if (!this.dead) {
                    lottieMessagePort.invokeVoid('freeRunEnded', { reqId: this.reqId, curFrame: frame }, this.port);
                }
                return;
            }
            this.armFreeRun();
        });
    }
    initOffscreen(offscreen) {
        this.offscreen = true;
        this.canvases = offscreen.canvases;
        // the UI cacheName is generated from pre-pixelRatio dimensions while this item renders at the
        // scaled size; the cache is shared across tabs (SharedWorker pool) and tabs can differ in
        // effective dpr - key by the scaled dimensions so a hit never serves a wrong-size bitmap
        this.cacheName = offscreen.cacheName && `${this.wasmUrl}|${offscreen.cacheName}-${this.width}x${this.height}`;
        this.cachingDelta = offscreen.cachingDelta;
        this.color = offscreen.color;
        this.compositorDelivery = offscreen.compositorDelivery;
        this.contexts = offscreen.canvases.map((canvas) => canvas.getContext('2d'));
        if (this.cacheName) {
            let entry = framesCacheByName.get(this.cacheName);
            if (!entry) {
                framesCacheByName.set(this.cacheName, entry = { frames: new Map(), refs: new Set() });
            }
            entry.refs.add(this.reqId);
            this.cacheEntry = entry;
        }
    }
    init(json, tlottie, fitzModifier) {
        if (this.dead) {
            throw makeError('ITEM_DESTROYED');
        }
        this.tlottie = tlottie;
        // this.context = canvas.getContext('2d');
        /* let frame = 0;
        setInterval(() => {
          if(frame >= this.frameCount) frame = 0;
          let _frame = frame++;
          this.render(_frame, null);
        }, 1000 / this.fps); */
        try {
            const animation = this.tlottie.createAnimation(json, fitzModifier);
            this.handle = animation.handle;
            this.frameCount = animation.frameCount;
            this.fps = Math.max(1, Math.min(60, animation.frameRate));
            if (!this.raw && IS_IMAGE_BITMAP_SUPPORTED) {
                this.imageData = new ImageData(this.width, this.height);
            }
            return {
                frameCount: this.frameCount,
                fps: this.fps
            };
        }
        catch (e) {
            console.error('init TLottieItem error:', e);
            throw e;
        }
    }
    assertRenderable(frameNo) {
        if (this.dead || this.handle === undefined) {
            throw makeError('ITEM_DESTROYED');
        }
        if (this.frameCount < frameNo || frameNo < 0) {
            throw makeError('FRAME_OUT_OF_RANGE');
        }
    }
    renderToHeap(frameNo) {
        return this.tlottie.render(this.handle, frameNo, this.width, this.height);
    }
    heapToBitmap(data) {
        this.imageData.data.set(data);
        return createImageBitmap(this.imageData).then((bitmap) => {
            if (this.dead) {
                throw makeError('ITEM_DESTROYED');
            }
            return bitmap;
        });
    }
    render(frameNo, clamped) {
        this.assertRenderable(frameNo);
        // return;
        try {
            const data = this.renderToHeap(frameNo);
            if (this.imageData) {
                return this.heapToBitmap(data).then((imageBitmap) => {
                    return new SuperMessagePort.TransferableResult({ frameNo, frame: imageBitmap }, [imageBitmap]);
                });
            }
            else {
                if (!clamped) {
                    clamped = new Uint8ClampedArray(data);
                }
                else {
                    clamped.set(data);
                }
                // this.context.putImageData(new ImageData(clamped, this.width, this.height), 0, 0);
                return new SuperMessagePort.TransferableResult({ frameNo, frame: clamped }, [clamped.buffer]);
            }
        }
        catch (e) {
            console.error('Render error:', e);
            this.dead = true;
            throw e;
        }
    }
    renderOffscreen(frameNo, withDelivery = true) {
        this.assertRenderable(frameNo);
        const entry = this.cacheEntry;
        const cachedBitmap = entry === null || entry === void 0 ? void 0 : entry.frames.get(frameNo);
        if (cachedBitmap) {
            this.stage(cachedBitmap, frameNo, true);
            return withDelivery && this.compositorDelivery ? this.deliver(frameNo) : { frameNo };
        }
        try {
            const data = this.renderToHeap(frameNo);
            return this.heapToBitmap(data).then((bitmap) => {
                let inCache = false;
                if (entry && this.cachingDelta && (frameNo % this.cachingDelta || !frameNo)) { // today's exact UI cache write rule
                    entry.frames.set(frameNo, bitmap);
                    inCache = true;
                }
                this.stage(bitmap, frameNo, inCache);
                return withDelivery && this.compositorDelivery ? this.deliver(frameNo) : { frameNo };
            });
        }
        catch (e) {
            console.error('Render error:', e);
            this.dead = true;
            throw e;
        }
    }
    // transfer-vs-cache rule: a cached bitmap must NEVER be transferred (it would detach
    // for every other item sharing the cache) - ship a copy; an uncached staged bitmap
    // transfers directly (emoji items have no canvases, nothing presents it)
    deliver(frameNo) {
        return __awaiter(this, void 0, void 0, function* () {
            const staged = this.stagedFrame;
            const port = staged && compositorPorts.get(this.port);
            if (!port) { // skip silently when the port is missing
                return { frameNo };
            }
            let frame;
            if (!this.stagedFrameInCache && this.stagedFrame === staged) {
                this.stagedFrame = undefined; // stagedFrameNo stays tracked (it is exportFrame's default)
                frame = staged;
            }
            else {
                frame = yield createImageBitmap(staged);
            }
            port.postMessage({ reqId: this.reqId, frame }, [frame]);
            return { frameNo };
        });
    }
    stage(bitmap, frameNo, inCache) {
        var _a;
        const previous = this.stagedFrame;
        if (previous && !this.stagedFrameInCache && previous !== bitmap) {
            (_a = previous.close) === null || _a === void 0 ? void 0 : _a.call(previous);
        }
        this.stagedFrame = bitmap;
        this.stagedFrameNo = frameNo;
        this.stagedFrameInCache = inCache;
    }
    paintStaged(context) {
        paintFrameTinted(context, this.stagedFrame, this.color);
    }
    presentFrame() {
        if (!this.stagedFrame) {
            return;
        }
        for (const context of this.contexts) {
            context.clearRect(0, 0, context.canvas.width, context.canvas.height);
            this.paintStaged(context);
        }
    }
    resizeCanvases(width, height) {
        this.canvases.forEach((canvas) => {
            canvas.width = width;
            canvas.height = height;
        });
    }
    setColor(color, reTint) {
        this.color = color;
        if (reTint && color) {
            this.contexts.forEach((context) => {
                applyColorOnContext(context, color, 0, 0, context.canvas.width, context.canvas.height);
            });
        }
    }
    exportFrame(frameNo) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            frameNo !== null && frameNo !== void 0 ? frameNo : (frameNo = (_a = this.stagedFrameNo) !== null && _a !== void 0 ? _a : 0);
            if (this.stagedFrameNo !== frameNo || !this.stagedFrame) {
                yield this.renderOffscreen(frameNo, false); // no delivery - the staged bitmap must survive for the export
            }
            const canvas = new OffscreenCanvas(this.width, this.height);
            const context = canvas.getContext('2d');
            this.paintStaged(context);
            const frame = canvas.transferToImageBitmap();
            return new SuperMessagePort.TransferableResult({ frameNo, frame }, [frame]);
        });
    }
    clearFramesCache() {
        var _a;
        if (this.cachingDelta === Infinity) {
            return;
        }
        const entry = this.cacheEntry;
        if (!entry || entry.refs.size > 1) {
            return;
        }
        for (const bitmap of entry.frames.values()) {
            if (bitmap === this.stagedFrame) {
                this.stagedFrameInCache = false; // closed on the next stage() replace
                continue;
            }
            (_a = bitmap.close) === null || _a === void 0 ? void 0 : _a.call(bitmap);
        }
        entry.frames.clear();
    }
    playFreeRun(params) {
        this.stopFreeRun('play');
        this.freeRun = Object.assign(Object.assign({}, params), { timeout: undefined, frThen: Date.now() });
        if (suspendedPorts.has(this.port)) {
            this.freeRunSuspended = true; // starts on resumeTab
            return;
        }
        this.armFreeRun();
    }
    pauseFreeRun() {
        const curFrame = this.freeRun ? this.freeRun.curFrame : this.stagedFrameNo;
        this.stopFreeRun('pause');
        return { curFrame };
    }
    updateFreeRun(params) {
        const freeRun = this.freeRun;
        if (!freeRun) {
            return;
        }
        safeAssign(freeRun, params); // skips undefined values
    }
    suspendFreeRun() {
        const freeRun = this.freeRun;
        if (!freeRun) {
            return;
        }
        if (freeRun.timeout !== undefined) {
            clearTimeout(freeRun.timeout);
            freeRun.timeout = undefined;
        }
        this.freeRunSuspended = true;
    }
    resumeFreeRun() {
        const freeRun = this.freeRun;
        if (!freeRun || !this.freeRunSuspended) {
            return;
        }
        this.freeRunSuspended = false;
        freeRun.frThen = Date.now(); // resnap the deadline past the suspension gap
        this.armFreeRun();
    }
    stopFreeRun(reason = '?') {
        const freeRun = this.freeRun;
        if (!freeRun) {
            return;
        }
        if (freeRun.timeout !== undefined) {
            clearTimeout(freeRun.timeout);
        }
        this.freeRun = undefined;
        this.freeRunSuspended = false;
    }
    armFreeRun() {
        const freeRun = this.freeRun;
        if (!freeRun || freeRun.timeout !== undefined) {
            return;
        }
        const now = Date.now();
        freeRun.frThen = Math.max(now, freeRun.frThen + freeRun.frInterval); // deadline-corrected cadence
        freeRun.timeout = setTimeout(this.freeRunTick, freeRun.frThen - now);
    }
    destroy() {
        var _a, _b, _c;
        this.dead = true;
        this.stopFreeRun();
        if (this.handle !== undefined) {
            this.tlottie.destroyAnimation(this.handle);
        }
        if (this.offscreen) {
            const entry = this.cacheEntry;
            if (entry) {
                entry.refs.delete(this.reqId);
                if (!entry.refs.size) {
                    for (const bitmap of entry.frames.values()) {
                        (_a = bitmap.close) === null || _a === void 0 ? void 0 : _a.call(bitmap);
                    }
                    entry.frames.clear();
                    framesCacheByName.delete(this.cacheName);
                }
                this.cacheEntry = undefined;
            }
            if (this.stagedFrame && !this.stagedFrameInCache) {
                (_c = (_b = this.stagedFrame).close) === null || _c === void 0 ? void 0 : _c.call(_b);
            }
            this.stagedFrame = undefined;
            this.canvases = this.contexts = undefined;
        }
    }
}
const items = {};
const destroyItem = (reqId) => {
    const item = items[reqId];
    if (!item) {
        return;
    }
    item.destroy();
    delete items[reqId];
};
const withItem = (reqId, callback) => {
    const item = items[reqId];
    if (item)
        return callback(item);
};
const forEachItemOfSource = (source, callback) => {
    for (const reqId in items) {
        const item = items[reqId];
        if (item.port === source) {
            callback(item, reqId);
        }
    }
};
lottieMessagePort.addMultipleEventsListeners({
    terminate: () => {
        ctx.close();
    },
    port: (_, __, event) => {
        lottieMessagePort.attachPort(event.ports[0]);
    },
    loadFromData: (_a, source_1) => __awaiter(void 0, [_a, source_1], void 0, function* ({ reqId, blob, wasmUrl, width, height, toneIndex, raw, offscreen }, source) {
        const item = items[reqId] = new TLottieItem(reqId, width, height, wasmUrl, raw /* , canvas */);
        item.port = source;
        try {
            if (offscreen) {
                item.initOffscreen(offscreen);
            }
            const json = yield readBlobAsText(blob);
            const tlottie = yield loadTLottieWasm(wasmUrl);
            const fitzModifier = typeof (toneIndex) === 'number' && Number.isInteger(toneIndex) && toneIndex >= 1 && toneIndex <= 5 ?
                toneIndex : 0;
            // ! WARNING, с этой проверкой не все стикеры работают, например - ДУРКА
            /* if(!/"tgs":\s*?1./.test(jsString)) {
              throw new Error('Invalid file');
            } */
            /* let perf = performance.now();
            let json = JSON.parse(jsString);
            console.log('sticker decode:', performance.now() - perf); */
            // console.log('Rendering sticker:', reqId, 'now rendered:', Object.keys(items).length);
            return item.init(json, tlottie, fitzModifier);
        }
        catch (err) {
            destroyItem(reqId);
            console.error('Unable to load lottie animation:', err);
            throw err;
        }
    }),
    destroy: ({ reqId }) => {
        destroyItem(reqId);
    },
    renderFrame: ({ reqId, frameNo, clamped }) => {
        const item = items[reqId];
        return (item.offscreen ? item.renderOffscreen(frameNo) : item.render(frameNo, clamped));
    },
    presentFrame: (_a) => __awaiter(void 0, [_a], void 0, function* ({ reqId, frameNo }) {
        return withItem(reqId, (item) => __awaiter(void 0, void 0, void 0, function* () {
            item.presentFrame();
            return { frameNo };
        }));
    }),
    resizeCanvases: ({ reqId, width, height }) => withItem(reqId, (item) => item.resizeCanvases(width, height)),
    setColor: ({ reqId, color, reTint }) => withItem(reqId, (item) => item.setColor(color, reTint)),
    exportFrame: ({ reqId, frameNo }) => withItem(reqId, (item) => item.exportFrame(frameNo)),
    clearFramesCache: ({ reqId }) => withItem(reqId, (item) => item.clearFramesCache()),
    compositorPort: (_, source, event) => {
        compositorPorts.set(source, event.ports[0]);
    },
    playFreeRun: ({ reqId, curFrame, frInterval, skipDelta, direction, minFrame, maxFrame, loop }) => withItem(reqId, (item) => {
        item.playFreeRun({ curFrame, frInterval, skipDelta, direction, minFrame, maxFrame, loop });
    }),
    pauseFreeRun: (_a) => __awaiter(void 0, [_a], void 0, function* ({ reqId }) { return withItem(reqId, (item) => item.pauseFreeRun()); }),
    updateFreeRun: (_a) => {
        var { reqId } = _a, params = __rest(_a, ["reqId"]);
        return withItem(reqId, (item) => item.updateFreeRun(params));
    },
    suspendTab: (_, source) => {
        suspendedPorts.add(source);
        forEachItemOfSource(source, (item) => item.suspendFreeRun());
    },
    debugTag: () => 'tlottie-simd-4', // bump on worker edits to verify the running bundle
    resumeTab: (_, source) => {
        suspendedPorts.delete(source);
        forEachItemOfSource(source, (item) => item.resumeFreeRun());
    }
});
if (typeof (MessageChannel) !== 'undefined')
    listenMessagePort(lottieMessagePort, (source) => {
        const channel = new MessageChannel();
        lottieMessagePort.attachPort(channel.port1);
        lottieMessagePort.invokeVoid('port', undefined, source, [channel.port2]);
    }, (source) => {
        forEachItemOfSource(source, (item, reqId) => destroyItem(reqId));
        const compositorPort = compositorPorts.get(source);
        if (compositorPort) {
            compositorPort.close();
            compositorPorts.delete(source);
        }
        suspendedPorts.delete(source);
    });
