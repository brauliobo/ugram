import applyColorOnContext, { paintFrameTinted } from '@helpers/canvas/applyColorOnContext';
import listenMessagePort from '@helpers/listenMessagePort';
import compositorMessagePort from '@lib/customEmoji/compositorMessagePort';
import { CUSTOM_EMOJI_FADE_IN_DURATION, CUSTOM_EMOJI_FRAME_INTERVAL } from '@lib/customEmoji/constants';
const renderers = new Map();
const latestFrames = new Map(); // playerReqId -> latest frame
const cachedPlayerFrames = new Map(); // playerReqId -> Map<frameNo, ImageBitmap>
const decodePorts = new Map(); // lottie workerId -> port
const stickerRenderers = new Map(); // lottie item reqId -> sticker surface(s)
// mirrors the shared lottie worker's paintStaged(): draw the frame 1:1, then optional color tint
const paintSticker = (sticker) => {
    const { latestFrame, color } = sticker;
    if (!latestFrame) {
        return;
    }
    for (const { canvas, context } of sticker.surfaces) {
        context.clearRect(0, 0, canvas.width, canvas.height);
        paintFrameTinted(context, latestFrame, color);
    }
};
let flushTimeout;
const withRenderer = (rendererId, callback) => {
    const renderer = renderers.get(rendererId);
    if (renderer)
        callback(renderer);
};
const forEachRendererReferencing = (playerReqId, callback) => {
    for (const renderer of renderers.values()) {
        for (const group of renderer.groups.values()) {
            if (group.playerReqId === playerReqId) {
                callback(renderer);
                break;
            }
        }
    }
};
const isPlayerReferenced = (playerReqId) => {
    let referenced = false;
    forEachRendererReferencing(playerReqId, () => {
        referenced = true;
    });
    return referenced;
};
// without this, dead players' last bitmaps accumulate for the tab's lifetime
const releasePlayerFrameIfOrphan = (playerReqId) => {
    var _a, _b;
    if(isPlayerReferenced(playerReqId)) {
        return;
    }
    const cache = cachedPlayerFrames.get(playerReqId);
    const latest = latestFrames.get(playerReqId);
    if(cache) {
        for(const bitmap of cache.values()) {
            bitmap?.close?.();
        }
        cache.clear();
        cachedPlayerFrames.delete(playerReqId);
    } else {
        (_b = (_a = latest) === null || _a === void 0 ? void 0 : _a.close) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    latestFrames.delete(playerReqId);
};
// the exact op sequence of the UI renderer paint (customEmoji/renderer.ts render()) minus DOM;
// returns whether a fade is still in progress (so the flush loop keeps repainting for alpha)
const paintRenderer = (rendererId, renderer) => {
    const { canvas, context, dpr } = renderer;
    context.clearRect(0, 0, canvas.width, canvas.height);
    let fading = false;
    const now = performance.now();
    for (const [groupId, group] of renderer.groups) {
        if (!group.offsets.length) {
            continue;
        }
        const frame = latestFrames.get(group.playerReqId);
        if (!frame) {
            continue;
        }
        let alpha = 1;
        if (!group.skipFade && renderer.fadeEnabled) {
            if (!group.fadeStartTime) {
                group.fadeStartTime = now; // start the fade on first paint
            }
            alpha = Math.min(1, (now - group.fadeStartTime) / CUSTOM_EMOJI_FADE_IN_DURATION);
            if (alpha < 1) {
                fading = true;
            }
        }
        if (alpha < 1) {
            context.globalAlpha = alpha;
        }
        for (let i = 0; i < group.offsets.length; i += 3) {
            const top = Math.round(group.offsets[i] * dpr);
            const left = Math.round(group.offsets[i + 1] * dpr);
            let frameWidth = frame.width;
            let frameHeight = frame.height;
            const elementWidth = Math.round(group.offsets[i + 2] * dpr);
            if (elementWidth !== frameWidth) {
                frameWidth = elementWidth;
                frameHeight = elementWidth;
            }
            if (left < 0 || left > canvas.width - frameWidth) {
                continue;
            }
            context.drawImage(frame, left, top, frameWidth, frameHeight);
            if (group.textColored && renderer.color) {
                applyColorOnContext(context, renderer.color, left, top, frameWidth, frameHeight);
            }
        }
        if (alpha < 1) {
            context.globalAlpha = 1;
        }
        if (!group.painted && alpha >= 1) {
            group.painted = true; // one-shot; fires once the group is fully faded in (immediately when skipFade / fade disabled). re-armed by resetFade
            compositorMessagePort.invokeVoid('groupPainted', { rendererId, groupId });
        }
    }
    return fading;
};
const flush = () => {
    flushTimeout = undefined;
    let anyFading = false;
    for (const [rendererId, renderer] of renderers) {
        if (!renderer.dirty || renderer.suspended) {
            continue;
        }
        const fading = paintRenderer(rendererId, renderer);
        renderer.dirty = fading; // keep fading renderers dirty so alpha animates even when frames pause
        anyFading || (anyFading = fading);
    }
    if (anyFading) {
        scheduleFlush(); // re-arm while anything is dirty, self-stop otherwise
    }
};
const scheduleFlush = () => {
    if (flushTimeout !== undefined) {
        return;
    }
    // single coalescing timer; no rAF anywhere (timer discipline matches the lottie workers)
    flushTimeout = setTimeout(flush, CUSTOM_EMOJI_FRAME_INTERVAL);
};
const onDecodedFrame = ({data}) => {
    const sticker = stickerRenderers.get(data.reqId);
    if(sticker) {
        const prev = sticker.latestFrame;
        let nextFrame = data.frame;
        if(!nextFrame && data.frameNo !== undefined) {
            nextFrame = cachedPlayerFrames.get(data.reqId)?.get(data.frameNo);
        }
        if(!nextFrame) {
            return;
        }
        if(data.cache && data.frameNo !== undefined) {
            let cache = cachedPlayerFrames.get(data.reqId);
            if(!cache) {
                cachedPlayerFrames.set(data.reqId, cache = new Map());
            }
            const oldCached = cache.get(data.frameNo);
            if(oldCached && oldCached !== nextFrame) {
                oldCached.close?.();
            }
            cache.set(data.frameNo, nextFrame);
        } else if(prev && prev !== nextFrame && !cachedPlayerFrames.has(data.reqId)) {
            prev.close?.();
        }
        sticker.latestFrame = nextFrame;
        paintSticker(sticker); // dedicated worker => same-process placeholder present, no cross-process frame sink
        return;
    }
    let nextFrame = data.frame;
    if(!nextFrame && data.frameNo !== undefined) {
        nextFrame = cachedPlayerFrames.get(data.reqId)?.get(data.frameNo);
        if(!nextFrame) {
            return;
        }
    }
    let dirty = false;
    let hasActiveRenderer = false;
    forEachRendererReferencing(data.reqId, (renderer) => {
        renderer.dirty = dirty = true;
        if(!renderer.suspended) {
            hasActiveRenderer = true;
        }
    });
    if(!dirty) {
        // no group references the player: either a trailing in-flight frame racing a detach
        // (the decode ports have no FIFO with the RPC port) or an early frame before attachGroup -
        // nothing would ever close the bitmap, and a live player posts the next one within ~16 ms
        if(data.frame) {
            data.frame.close?.();
        }
        releasePlayerFrameIfOrphan(data.reqId);
        return;
    }
    if(data.cache && data.frameNo !== undefined && data.frame) {
        let cache = cachedPlayerFrames.get(data.reqId);
        if(!cache) {
            cachedPlayerFrames.set(data.reqId, cache = new Map());
        }
        const prevCached = cache.get(data.frameNo);
        if(prevCached && prevCached !== data.frame) {
            prevCached.close?.();
        }
        cache.set(data.frameNo, data.frame);
    } else if(!cachedPlayerFrames.has(data.reqId)) {
        const prevLatest = latestFrames.get(data.reqId);
        if(prevLatest && prevLatest !== nextFrame) {
            prevLatest.close?.();
        }
    }
    latestFrames.set(data.reqId, nextFrame);
    if(hasActiveRenderer) {
        scheduleFlush();
    }
};
compositorMessagePort.addMultipleEventsListeners({
    attachRenderer: ({ rendererId, canvas, dpr, fadeEnabled }) => {
        renderers.set(rendererId, {
            canvas,
            context: canvas.getContext('2d'),
            dpr,
            color: undefined,
            fadeEnabled,
            groups: new Map(),
            dirty: false,
            suspended: false
        });
    },
    detachRenderer: ({ rendererId }) => withRenderer(rendererId, (renderer) => {
        renderers.delete(rendererId);
        for (const group of renderer.groups.values()) {
            releasePlayerFrameIfOrphan(group.playerReqId);
        }
    }),
    resizeRenderer: ({ rendererId, width, height }) => withRenderer(rendererId, (renderer) => {
        renderer.canvas.width = width; // resizing clears the canvas
        renderer.canvas.height = height;
        renderer.dirty = true;
        scheduleFlush();
    }),
    configRenderer: (payload) => withRenderer(payload.rendererId, (renderer) => {
        if ('color' in payload)
            renderer.color = payload.color;
        if ('fadeEnabled' in payload)
            renderer.fadeEnabled = payload.fadeEnabled;
        if ('dpr' in payload)
            renderer.dpr = payload.dpr;
        renderer.dirty = true;
        scheduleFlush();
    }),
    attachGroup: ({ rendererId, groupId, playerReqId, textColored, skipFade }) => withRenderer(rendererId, (renderer) => {
        const existing = renderer.groups.get(groupId);
        if (existing) {
            // re-attach (reactions re-render, instantView shared renderer): preserve offsets and
            // fadeStartTime so a visible group neither blanks nor re-fades; reset only painted
            // so groupPainted re-arms
            const previousPlayerReqId = existing.playerReqId;
            existing.playerReqId = playerReqId;
            existing.textColored = textColored;
            existing.skipFade = skipFade;
            existing.painted = false;
            if (previousPlayerReqId !== playerReqId) {
                releasePlayerFrameIfOrphan(previousPlayerReqId);
            }
            return;
        }
        renderer.groups.set(groupId, {
            playerReqId,
            textColored,
            skipFade,
            offsets: [],
            fadeStartTime: 0,
            painted: false
        });
    }),
    detachGroup: ({ rendererId, groupId }) => {
        const renderer = renderers.get(rendererId);
        const group = renderer === null || renderer === void 0 ? void 0 : renderer.groups.get(groupId);
        if (!group) {
            return;
        }
        renderer.groups.delete(groupId);
        renderer.dirty = true;
        // a detach means the player died globally (it is sent when the last synced-player
        // middleware drops) - sweep every renderer's groups still referencing it, otherwise
        // they would retain the dead player's last bitmap until those renderers detach entirely
        for (const otherRenderer of renderers.values()) {
            for (const [otherGroupId, otherGroup] of otherRenderer.groups) {
                if (otherGroup.playerReqId === group.playerReqId) {
                    otherRenderer.groups.delete(otherGroupId);
                    otherRenderer.dirty = true;
                }
            }
        }
        releasePlayerFrameIfOrphan(group.playerReqId);
        scheduleFlush();
    },
    resetFade: ({ rendererId, groupId }) => {
        var _a;
        const group = (_a = renderers.get(rendererId)) === null || _a === void 0 ? void 0 : _a.groups.get(groupId);
        if (!group) {
            return;
        }
        group.fadeStartTime = 0;
        group.painted = false; // fades + notifies again on viewport re-entry
    },
    setOffsets: ({ batch }) => {
        for (const { rendererId, groups } of batch) {
            const renderer = renderers.get(rendererId);
            if (!renderer) {
                continue;
            }
            for (const { groupId, offsets } of groups) {
                const group = renderer.groups.get(groupId);
                if (group) {
                    group.offsets = offsets; // empty array => group not painted
                }
            }
            renderer.dirty = true;
        }
        scheduleFlush();
    },
    clearRenderer: ({ rendererId }) => withRenderer(rendererId, (renderer) => {
        renderer.context.clearRect(0, 0, renderer.canvas.width, renderer.canvas.height);
        renderer.dirty = false;
    }),
    // legacy freeze parity for "every element paused but still on-screen" (groups keep their
    // offsets): a synced player shared with a playing surface (emoji-set popup over the panel)
    // keeps delivering frames - hold the last painted pixels and defer repaints until resume
    suspendRenderer: ({ rendererId, suspended }) => withRenderer(rendererId, (renderer) => {
        renderer.suspended = suspended;
        if (!suspended && renderer.dirty) { // catch up to the frames that arrived while frozen
            scheduleFlush();
        }
    }),
    attachSticker: ({ reqId, canvases, color }) => {
        var _a, _b, _c;
        (_c = (_b = (_a = stickerRenderers.get(reqId)) === null || _a === void 0 ? void 0 : _a.latestFrame) === null || _b === void 0 ? void 0 : _b.close) === null || _c === void 0 ? void 0 : _c.call(_b); // defensive: never leak a prior frame on re-attach
        const surfaces = canvases.map((canvas) => ({ canvas, context: canvas.getContext('2d') }));
        const sticker = { surfaces, color };
        stickerRenderers.set(reqId, sticker);
        paintSticker(sticker); // paint immediately if a frame is already staged (re-attach); no-op otherwise
    },
    detachSticker: ({ reqId }) => {
        var _a, _b;
        const sticker = stickerRenderers.get(reqId);
        if (!sticker) {
            return;
        }
        const cache = cachedPlayerFrames.get(reqId);
        if(cache) {
            for(const bitmap of cache.values()) {
                bitmap?.close?.();
            }
            cache.clear();
            cachedPlayerFrames.delete(reqId);
        } else {
            (_b = (_a = sticker.latestFrame) === null || _a === void 0 ? void 0 : _a.close) === null || _b === void 0 ? void 0 : _b.call(_a);
        }
        stickerRenderers.delete(reqId);
    },
    resizeSticker: ({ reqId, width, height }) => {
        const sticker = stickerRenderers.get(reqId);
        if (!sticker) {
            return;
        }
        for (const { canvas } of sticker.surfaces) { // writing width/height clears the canvas
            canvas.width = width;
            canvas.height = height;
        }
        paintSticker(sticker);
    },
    configSticker: ({ reqId, color }) => {
        const sticker = stickerRenderers.get(reqId);
        if (!sticker) {
            return;
        }
        sticker.color = color;
        paintSticker(sticker);
    },
    presentSticker: ({ reqId }) => {
        const sticker = stickerRenderers.get(reqId);
        if (sticker) { // re-blit the staged frame - a commit made while the placeholder was detached can be lost
            paintSticker(sticker);
        }
    },
    decodePort: ({ workerId }, _, event) => {
        var _a;
        const port = event.ports[0];
        decodePorts.set(workerId, port);
        port.onmessage = onDecodedFrame;
        (_a = port.start) === null || _a === void 0 ? void 0 : _a.call(port);
    }
});
listenMessagePort(compositorMessagePort);
