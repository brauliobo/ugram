var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
const getAuthoredFrameCount = (json, frameCount) => {
    if (frameCount !== 1) {
        return frameCount;
    }
    try {
        const data = JSON.parse(json);
        if (typeof (data === null || data === void 0 ? void 0 : data.ip) !== 'number' || typeof (data === null || data === void 0 ? void 0 : data.op) !== 'number') {
            return frameCount;
        }
        const authoredFrameCount = Math.floor(Math.fround(data.op) - Math.fround(data.ip));
        if (Number.isNaN(authoredFrameCount)) {
            return frameCount;
        }
        return Math.min(0xffffffff, Math.max(1, authoredFrameCount));
    }
    catch (_a) {
        return frameCount;
    }
};
const instantiate = (wasmUrl) => __awaiter(void 0, void 0, void 0, function* () {
    const response = yield fetch(wasmUrl);
    if (!response.ok) {
        throw new Error(`Failed to load tlottie WebAssembly: ${response.status}`);
    }
    if (typeof (WebAssembly.instantiateStreaming) === 'function') {
        try {
            return (yield WebAssembly.instantiateStreaming(response.clone(), {})).instance;
        }
        catch (err) {
            if (err instanceof WebAssembly.CompileError) {
                throw err;
            }
            // Some servers do not send application/wasm. The ArrayBuffer fallback
            // compiles the same response and preserves compatibility with them.
        }
    }
    return (yield WebAssembly.instantiate(yield response.arrayBuffer(), {})).instance;
});
export class TLottieWasm {
    constructor(exports) {
        this.encoder = new TextEncoder();
        this.staticAnimations = new Set();
        this.exports = exports;
    }
    static create(wasmUrl) {
        return __awaiter(this, void 0, void 0, function* () {
            const instance = yield instantiate(wasmUrl);
            return new TLottieWasm(instance.exports);
        });
    }
    createAnimation(json, fitzModifier = 0) {
        if (!Number.isInteger(fitzModifier) || fitzModifier < 0 || fitzModifier > 5) {
            throw new RangeError(`Invalid tlottie Fitz modifier: ${fitzModifier}`);
        }
        const bytes = this.encoder.encode(json);
        const pointer = this.exports.tlottie_alloc(bytes.length);
        if (!pointer) {
            throw new Error('tlottie input allocation failed');
        }
        let handle;
        try {
            new Uint8Array(this.exports.memory.buffer, pointer, bytes.length).set(bytes);
            handle = this.exports.tlottie_new_with_options(pointer, bytes.length, fitzModifier, 0, 0);
        }
        finally {
            this.exports.tlottie_free(pointer, bytes.length);
        }
        if (!handle) {
            throw new Error('tlottie rejected the animation');
        }
        const rendererFrameCount = this.exports.tlottie_frame_count(handle);
        const frameCount = getAuthoredFrameCount(json, rendererFrameCount);
        if (rendererFrameCount === 1 && frameCount > 1) {
            this.staticAnimations.add(handle);
        }
        return {
            handle,
            width: this.exports.tlottie_width(handle),
            height: this.exports.tlottie_height(handle),
            frameRate: this.exports.tlottie_frame_rate(handle),
            // Upstream collapses proven-static compositions to one render frame.
            // Keep their authored duration for the player's loop/onComplete timing.
            frameCount
        };
    }
    destroyAnimation(handle) {
        this.staticAnimations.delete(handle);
        this.exports.tlottie_drop(handle);
    }
    render(handle, frame, width, height) {
        const rendererFrame = this.staticAnimations.has(handle) ? 0 : frame;
        const pointer = this.exports.tlottie_render(handle, rendererFrame, width, height, 1);
        if (!pointer) {
            throw new Error('tlottie frame render failed');
        }
        // tlottie_render can grow memory. Always derive the view after the call and do
        // not retain it beyond the immediate copy into ImageData/output buffers.
        return new Uint8Array(this.exports.memory.buffer, pointer, width * height * 4);
    }
}
const tlottiePromises = new Map();
export default function loadTLottieWasm(wasmUrl) {
    let promise = tlottiePromises.get(wasmUrl);
    if (!promise) {
        promise = TLottieWasm.create(wasmUrl);
        tlottiePromises.set(wasmUrl, promise);
        promise.catch(() => {
            if (tlottiePromises.get(wasmUrl) === promise) {
                tlottiePromises.delete(wasmUrl);
            }
        });
    }
    return promise;
}
