/*
 * window.memoryReport() - a one-call snapshot of the structures that dominate this tab's memory.
 *
 * Chrome cannot answer "which subsystem is holding the gigabytes": the DevTools Memory tab only
 * accounts for the JS heap, and ImageBitmap / OffscreenCanvas backing stores - the bulk of what a
 * chat client keeps around - are external to it. So the app has to count its own registries.
 *
 * The `detached` numbers are the ones to watch: an object still registered while its element is out
 * of the DOM is one nothing will ever come back for. On a healthy tab they stay near zero.
 *
 * Reads everything off MOUNT_CLASS_TO rather than importing the registries, so this module stays a
 * leaf and cannot introduce an import cycle into the render path (see mountLogExport.ts for why that
 * matters here).
 */
import { MOUNT_CLASS_TO } from '@config/debug';
const formatBytes = (bytes) => (bytes / 1048576).toFixed(1) + ' MB';
const canvasBytes = (canvas) => (((canvas === null || canvas === void 0 ? void 0 : canvas.width) || 0) * ((canvas === null || canvas === void 0 ? void 0 : canvas.height) || 0) * 4);
const describe = (counted, bytes) => {
    const attached = counted.total - counted.detached;
    return `${counted.total} total | ${attached} attached | ${counted.detached} detached` +
        (bytes === undefined ? '' : ` | ${formatBytes(bytes)}`);
};
export default function memoryReport() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
    const ctx = MOUNT_CLASS_TO;
    const report = {};
    const memory = performance.memory;
    report.jsHeap = memory ? formatBytes(memory.usedJSHeapSize) : 'n/a';
    report.uptimeMinutes = Math.round(performance.now() / 60000);
    const renderers = { total: 0, detached: 0 };
    let rendererBytes = 0, rendererDetachedBytes = 0;
    (_a = ctx.emojiRenderers) === null || _a === void 0 ? void 0 : _a.forEach((renderer) => {
        ++renderers.total;
        const bytes = canvasBytes(renderer.canvas);
        rendererBytes += bytes;
        if (!renderer.isConnected) {
            ++renderers.detached;
            rendererDetachedBytes += bytes;
        }
    });
    report.customEmojiRenderers = describe(renderers, rendererBytes);
    report.customEmojiRenderersDetachedBytes = formatBytes(rendererDetachedBytes);
    const items = { total: 0, detached: 0 };
    const byGroup = {};
    (_c = (_b = ctx.animationIntersector) === null || _b === void 0 ? void 0 : _b.byPlayer) === null || _c === void 0 ? void 0 : _c.forEach((item) => {
        var _a;
        ++items.total;
        if ((_a = item.el) === null || _a === void 0 ? void 0 : _a.isConnected)
            return;
        ++items.detached;
        const key = `${item.group || '(none)'} | ${item.type || '?'}`;
        byGroup[key] = (byGroup[key] || 0) + 1;
    });
    report.animationItems = describe(items);
    // * Only the detached ones are broken down - a healthy tab leaves this empty
    report.detachedByGroup = byGroup;
    const players = { total: 0, detached: 0 };
    let playerBytes = 0;
    const allPlayers = Object.values(((_d = ctx.lottieLoader) === null || _d === void 0 ? void 0 : _d.players) || {});
    const asArray = (value) => Array.isArray(value) ? value : (value ? [value] : []);
    for (const player of allPlayers) {
        ++players.total;
        const canvases = asArray(player.canvas);
        let attached = false;
        for (const canvas of canvases) {
            playerBytes += canvasBytes(canvas);
            if (canvas.isConnected)
                attached = true;
        }
        // * An 'emoji' offscreen player owns no canvas of its own - it paints onto its renderer's - so
        // * fall back to its containers. LottiePlayer.el is an ARRAY: reading .isConnected off it
        // * directly is always undefined and would report every such player as detached.
        if (!attached)
            attached = asArray(player.el).some((el) => el.isConnected);
        if (!attached)
            ++players.detached;
    }
    report.lottiePlayers = describe(players, playerBytes);
    let frames = 0, frameBytes = 0;
    (_f = (_e = ctx.framesCache) === null || _e === void 0 ? void 0 : _e.cache) === null || _f === void 0 ? void 0 : _f.forEach((entry) => {
        var _a, _b, _c, _d;
        (_a = entry.frames) === null || _a === void 0 ? void 0 : _a.forEach((frame) => frameBytes += frame.byteLength || 0);
        (_b = entry.framesNew) === null || _b === void 0 ? void 0 : _b.forEach((frame) => frameBytes += canvasBytes(frame));
        frames += (((_c = entry.frames) === null || _c === void 0 ? void 0 : _c.size) || 0) + (((_d = entry.framesNew) === null || _d === void 0 ? void 0 : _d.size) || 0);
    });
    report.lottieFrameCache = `${((_h = (_g = ctx.framesCache) === null || _g === void 0 ? void 0 : _g.cache) === null || _h === void 0 ? void 0 : _h.size) || 0} caches | ${frames} frames | ${formatBytes(frameBytes)}`;
    const canvases = document.querySelectorAll('canvas');
    let domCanvasBytes = 0;
    canvases.forEach((canvas) => domCanvasBytes += canvasBytes(canvas));
    report.domCanvases = `${canvases.length} | ${formatBytes(domCanvasBytes)}`;
    report.domNodes = document.getElementsByTagName('*').length;
    report.domVideos = document.querySelectorAll('video').length;
    report.chatStack = (_l = (_k = (_j = ctx.appImManager) === null || _j === void 0 ? void 0 : _j.chats) === null || _k === void 0 ? void 0 : _k.length) !== null && _l !== void 0 ? _l : -1;
    console.table(report);
    if (Object.keys(byGroup).length) {
        console.warn('[memoryReport] detached animation items by group:');
        console.table(byGroup);
    }
    return report;
}
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.memoryReport = memoryReport);
