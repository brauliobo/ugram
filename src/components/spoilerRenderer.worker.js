import callbackify from '@helpers/callbackify';
import applyColorOnContext from '@helpers/canvas/applyColorOnContext';
import { defaultEasing, simpleEasing, unwrapEasing } from '@helpers/easings';
import DotRendererCore, { drawClippingCircle } from '@components/dotRendererCore';
import { drawImageFromSource } from '@components/messageSpoilerOverlay/drawImageFromSource';
const ctx = self;
const FRAME_INTERVAL = 1000 / 60;
const ports = new Set();
const textSims = new Map();
const mediaSims = new Map();
let timerId;
const createSim = (init) => {
    const canvas = new OffscreenCanvas(init.width * init.dpr, init.height * init.dpr);
    const core = new DotRendererCore(canvas, { vertex: init.vertexURL, fragment: init.fragmentURL });
    core.resize(init.width, init.height, init.dpr, init.config);
    core.init();
    return { core, canvas };
};
const drawMediaTarget = (sim, target, dpr) => {
    const { canvas, context, x, y, reveal } = target;
    const { width, height } = canvas;
    context.clearRect(0, 0, width, height);
    if (!reveal) {
        context.drawImage(sim.canvas, x, y, width, height, 0, 0, width, height);
    }
    else {
        const progress = simpleEasing(Math.min((Date.now() - reveal.startTime) / reveal.duration, 1));
        // Zoom (push) the particles
        const scaledProgress = Math.pow(progress, 2) /* * Math.sqrt(progress) */ * 0.5;
        context.drawImage(sim.canvas, x + reveal.coords.x * scaledProgress, y + reveal.coords.y * scaledProgress, width * (1 - scaledProgress), height * (1 - scaledProgress), 0, 0, width, height);
        // Draw a clipping circle growing from where the user clicked
        drawClippingCircle(context, progress, reveal.coords, reveal.maxDist, dpr);
        if (progress >= 1) {
            target.revealed = true;
        }
    }
    if (target.color) {
        applyColorOnContext(context, target.color, 0, 0, width, height);
    }
};
const getUnwrapProgress = (unwrap) => {
    const linear = Math.min((Date.now() - unwrap.startTime) / unwrap.duration, 1);
    return unwrap.from + (unwrap.to - unwrap.from) * unwrap.easing(linear);
};
const isUnwrapSettled = (unwrap) => (Date.now() - unwrap.startTime) >= unwrap.duration;
const drawOverlayTarget = (sim, target) => {
    const { canvas, context, scratch, scratchContext, dpr, rects, backgroundColor, particleColor } = target;
    const sourceCanvas = (sim === null || sim === void 0 ? void 0 : sim.core.inited) ? sim.canvas : undefined;
    let { unwrap } = target;
    if (unwrap && !unwrap.to && isUnwrapSettled(unwrap)) { // the wrap-back has finished
        unwrap = target.unwrap = undefined;
    }
    const progress = unwrap ? getUnwrapProgress(unwrap) : 0;
    const coords = unwrap === null || unwrap === void 0 ? void 0 : unwrap.coords;
    context.clearRect(0, 0, canvas.width, canvas.height);
    for (const rect of rects) {
        const x = rect.left;
        const y = Math.max(0, rect.top);
        const dw = rect.width;
        const dh = rect.height;
        context.fillStyle = rect.color || backgroundColor;
        context.fillRect(x * dpr, y * dpr, dw * dpr, dh * dpr);
        if (!sourceCanvas)
            continue;
        scratchContext.clearRect(x * dpr, y * dpr, dw * dpr, dh * dpr);
        if (!coords) {
            drawImageFromSource(scratchContext, sourceCanvas, x * dpr, y * dpr, dw * dpr, dh * dpr, x * dpr, y * dpr, dw * dpr, dh * dpr);
        }
        else {
            const scaledProgress = Math.pow(progress, 2) /* * Math.sqrt(progress) */ * 0.4;
            drawImageFromSource(scratchContext, sourceCanvas, (x + (coords[0] - x) * scaledProgress) * dpr, (y + (coords[1] - y) * scaledProgress) * dpr, dw * (1 - scaledProgress) * dpr, dh * (1 - scaledProgress) * dpr, x * dpr, y * dpr, dw * dpr, dh * dpr);
        }
        applyColorOnContext(scratchContext, particleColor, x * dpr, y * dpr, dw * dpr, dh * dpr);
        context.drawImage(scratch, x * dpr, y * dpr, dw * dpr, dh * dpr, x * dpr, y * dpr, dw * dpr, dh * dpr);
    }
    if (coords && unwrap.maxDist) {
        context.save();
        context.globalCompositeOperation = 'destination-out';
        context.fillStyle = 'white';
        context.shadowBlur = unwrap.maxDist / 3.5 * dpr * progress;
        context.shadowColor = 'white';
        context.beginPath();
        context.arc(coords[0] * dpr, coords[1] * dpr, unwrap.maxDist * progress * dpr, 0, 2 * Math.PI);
        context.fill();
        context.globalCompositeOperation = 'source-over';
        context.restore();
    }
    target.needsRedraw = false;
};
const isMediaTargetActive = (target) => !target.revealed && (target.playing || !!target.reveal);
const isOverlayTargetActive = (target) => target.playing || target.needsRedraw || (target.unwrap && (!target.unwrap.to || !isUnwrapSettled(target.unwrap)));
const needsFrame = () => {
    for (const state of ports) {
        for (const target of state.mediaTargets.values()) {
            if (isMediaTargetActive(target))
                return true;
        }
        for (const target of state.overlayTargets.values()) {
            if (isOverlayTargetActive(target))
                return true;
        }
    }
    return false;
};
const frame = () => {
    const textDprsNeeded = new Set();
    ports.forEach((state) => {
        for (const target of state.overlayTargets.values()) {
            if (isOverlayTargetActive(target))
                textDprsNeeded.add(target.dpr);
        }
    });
    textDprsNeeded.forEach((dpr) => { var _a; return (_a = textSims.get(dpr)) === null || _a === void 0 ? void 0 : _a.core.draw(); });
    const mediaDprsNeeded = new Set();
    ports.forEach((state) => {
        for (const target of state.mediaTargets.values()) {
            if (isMediaTargetActive(target)) {
                mediaDprsNeeded.add(state.mediaDpr);
                break;
            }
        }
    });
    mediaDprsNeeded.forEach((dpr) => { var _a; return (_a = mediaSims.get(dpr)) === null || _a === void 0 ? void 0 : _a.core.draw(); });
    ports.forEach((state) => {
        const mediaSim = mediaSims.get(state.mediaDpr);
        if (mediaSim) {
            state.mediaTargets.forEach((target) => {
                if (!isMediaTargetActive(target))
                    return;
                drawMediaTarget(mediaSim, target, state.mediaDpr);
            });
        }
        state.overlayTargets.forEach((target) => {
            if (!isOverlayTargetActive(target))
                return;
            drawOverlayTarget(textSims.get(target.dpr), target);
        });
    });
    // setTimeout instead of requestAnimationFrame — nothing is presented from the
    // simulation canvases, the cadence only drives the simulation steps
    timerId = needsFrame() ? ctx.setTimeout(frame, FRAME_INTERVAL) : undefined;
};
const ensureLoop = () => {
    if (timerId !== undefined || !needsFrame())
        return;
    const now = Date.now();
    textSims.forEach((sim) => sim.core.lastDrawTime = now);
    mediaSims.forEach((sim) => sim.core.lastDrawTime = now);
    frame();
};
/**
 * Frees the GL resources of the simulations no connected tab uses anymore
 * (the last tab left, or a tab re-inited with another device pixel ratio)
 */
const pruneSims = () => {
    const textDprs = new Set();
    const mediaDprs = new Set();
    ports.forEach((state) => {
        if (state.textDpr !== undefined)
            textDprs.add(state.textDpr);
        if (state.mediaDpr !== undefined)
            mediaDprs.add(state.mediaDpr);
        state.overlayTargets.forEach((target) => textDprs.add(target.dpr));
    });
    textSims.forEach(({ core }, dpr) => {
        if (!textDprs.has(dpr)) {
            core.destroy();
            textSims.delete(dpr);
        }
    });
    mediaSims.forEach(({ core }, dpr) => {
        if (!mediaDprs.has(dpr)) {
            core.destroy();
            mediaSims.delete(dpr);
        }
    });
};
const removePort = (state) => {
    if (!ports.delete(state))
        return;
    pruneSims();
};
const handleMessage = (state, message) => {
    switch (message.type) {
        case 'text-init': {
            state.textDpr = message.dpr;
            let sim = textSims.get(message.dpr);
            if (!sim)
                textSims.set(message.dpr, sim = createSim(message));
            pruneSims();
            callbackify(sim.core.init(), () => state.port.postMessage({ type: 'text-inited' }));
            break;
        }
        case 'media-init': {
            state.mediaDpr = message.dpr;
            let sim = mediaSims.get(message.dpr);
            if (!sim)
                mediaSims.set(message.dpr, sim = createSim(message));
            pruneSims();
            callbackify(sim.core.init(), () => state.port.postMessage({ type: 'media-inited' }));
            break;
        }
        case 'media-attach': {
            state.mediaTargets.set(message.id, {
                canvas: message.canvas,
                context: message.canvas.getContext('2d'),
                x: message.x,
                y: message.y,
                color: message.color
            });
            break;
        }
        case 'media-play': {
            const target = state.mediaTargets.get(message.id);
            if (!target)
                break;
            target.playing = true;
            ensureLoop();
            break;
        }
        case 'media-pause': {
            const target = state.mediaTargets.get(message.id);
            if (target)
                target.playing = false;
            break;
        }
        case 'media-reveal': {
            const target = state.mediaTargets.get(message.id);
            if (!target || target.revealed)
                break;
            target.reveal = {
                coords: message.coords,
                maxDist: message.maxDist,
                duration: message.duration,
                startTime: Date.now()
            };
            ensureLoop();
            break;
        }
        case 'media-detach': {
            state.mediaTargets.delete(message.id);
            break;
        }
        case 'overlay-attach': {
            const scratch = new OffscreenCanvas(message.canvas.width, message.canvas.height);
            state.overlayTargets.set(message.id, {
                canvas: message.canvas,
                context: message.canvas.getContext('2d'),
                scratch,
                scratchContext: scratch.getContext('2d'),
                dpr: message.dpr,
                rects: [],
                backgroundColor: 'transparent',
                particleColor: 'white'
            });
            break;
        }
        case 'overlay-update': {
            const target = state.overlayTargets.get(message.id);
            if (!target)
                break;
            if (target.canvas.width !== message.width || target.canvas.height !== message.height) {
                target.canvas.width = target.scratch.width = message.width;
                target.canvas.height = target.scratch.height = message.height;
            }
            target.rects = message.rects;
            target.backgroundColor = message.backgroundColor;
            target.particleColor = message.particleColor;
            target.needsRedraw = true;
            ensureLoop();
            break;
        }
        case 'overlay-unwrap': {
            const target = state.overlayTargets.get(message.id);
            if (!target)
                break;
            target.unwrap = {
                coords: message.coords,
                maxDist: message.maxDist,
                from: 0,
                to: 1,
                duration: message.duration,
                startTime: Date.now(),
                easing: unwrapEasing
            };
            ensureLoop();
            break;
        }
        case 'overlay-wrap': {
            const target = state.overlayTargets.get(message.id);
            if (!(target === null || target === void 0 ? void 0 : target.unwrap))
                break;
            target.unwrap = Object.assign(Object.assign({}, target.unwrap), { from: getUnwrapProgress(target.unwrap), to: 0, duration: message.duration, startTime: Date.now(), easing: defaultEasing });
            ensureLoop();
            break;
        }
        case 'overlay-reset': {
            const target = state.overlayTargets.get(message.id);
            if (!target)
                break;
            target.unwrap = undefined;
            target.needsRedraw = true;
            ensureLoop();
            break;
        }
        case 'overlay-clear': {
            const target = state.overlayTargets.get(message.id);
            if (!target)
                break;
            target.rects = [];
            target.context.clearRect(0, 0, target.canvas.width, target.canvas.height);
            break;
        }
        case 'overlay-play': {
            const target = state.overlayTargets.get(message.id);
            if (!target)
                break;
            target.playing = true;
            ensureLoop();
            break;
        }
        case 'overlay-pause': {
            const target = state.overlayTargets.get(message.id);
            if (target)
                target.playing = false;
            break;
        }
        case 'overlay-detach': {
            state.overlayTargets.delete(message.id);
            pruneSims();
            break;
        }
        case 'bye': {
            removePort(state);
            break;
        }
    }
};
const setupPort = (port) => {
    var _a;
    const state = { port, mediaTargets: new Map(), overlayTargets: new Map() };
    ports.add(state);
    port.onmessage = (event) => handleMessage(state, event.data);
    // fires when the other side's document is destroyed (where supported)
    (_a = port.addEventListener) === null || _a === void 0 ? void 0 : _a.call(port, 'close', () => removePort(state));
};
if (typeof (DedicatedWorkerGlobalScope) !== 'undefined' && self instanceof DedicatedWorkerGlobalScope) {
    setupPort(ctx);
}
else {
    self.onconnect = (event) => setupPort(event.ports[0]);
}
