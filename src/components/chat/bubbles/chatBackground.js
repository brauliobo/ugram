/**
 * Chat background — gradient + optional pattern/image, with cross-fade transitions.
 *
 * Two consumers:
 *  1. `createChatBackground` native controller — used by inline previews.
 *  2. `appChatBackground` singleton — page-wide background mounted on body, driven imperatively
 *     by `index.ts` (initial load) and `appImManager` / `Chat` (per-peer updates).
 *
 * The component double-buffers two DOM layers ("slots"): one is currently visible to the user,
 * the other is built offstage. When a new background is ready we swap their roles via opacity
 * cross-fade. Race protection is handled via `tempId`: each effect run claims a fresh id; if a
 * newer run starts mid-flight the older one bails after disposing its half-built renderers.
 */
import themeControllerSingleton from '@helpers/themeController';
import {getColorsFromWallPaper} from '@helpers/color';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import ChatBackgroundPatternRenderer from '@components/chat/patternRenderer';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import appDownloadManager from '@lib/appDownloadManager';
import renderImageFromUrl from '@helpers/dom/renderImageFromUrl';
import {averageColorFromCanvas, averageColorFromImage} from '@helpers/averageColor';
import highlightingColor from '@helpers/highlightingColor';
import rootScope from '@lib/rootScope';
import windowSize from '@helpers/windowSize';
import {logger, LogTypes} from '@lib/logger';
import {MOUNT_CLASS_TO} from '@config/debug';
import {DEFAULT_BACKGROUND_SLUG, migrateFactoryDefaultWallpaperForSwift} from '@config/app';
import {appState} from '@stores/appState';
import {appSettings} from '@stores/appSettings';
import {getUgramUxPresetId} from '@/ugram/ux';
import classNames from '@helpers/string/classNames';
import noop from '@helpers/noop';
import styles from '@components/chat/bubbles/chatBackground.module.scss';
const FADE_TRANSITION_CLASSES = [
    styles.SlotFade,
    styles.SlotCrossfadeForwards,
    styles.SlotCrossfadeBackwards
];
const log = logger('CHAT-BG', LogTypes.Log | LogTypes.Warn | LogTypes.Error);
async function resolveFromPeer(peerId, managers) {
    if(!peerId.isUser())
        return {};
    const full = await managers.appProfileManager.getCachedFullUser(peerId.toUserId());
    if(full?.wallpaper)
        return {wallPaper: full.wallpaper};
    if(full?.theme) {
        const themeEmoticon = 'emoticon' in full.theme ? full.theme.emoticon : undefined;
        const acctTheme = appState.accountThemes.themes?.find((theme) => theme.emoticon === themeEmoticon);
        if(acctTheme) {
            const wallPaper = acctTheme.settings?.find((settings) => settings.wallpaper)?.wallpaper;
            return {theme: acctTheme, wallPaper};
        }
    }
    return {};
}
function resolveBackgroundSync(options, themeController) {
    const globalTheme = themeController.getTheme();
    const theme = options.theme ?? globalTheme;
    const wallPaper = options.wallPaper ?? themeController.getThemeSettings(theme).wallpaper;
    const isGlobalWallpaper = !options.wallPaper && (!options.theme || options.theme === globalTheme);
    const isSwiftPresentation = getUgramUxPresetId(appSettings.ugram) === 'swift';
    const themeName = theme.name;
    const isDarkTheme = themeName === 'night' || themeName === 'tinted';
    return {
        theme,
        wallPaper: isGlobalWallpaper && isSwiftPresentation ?
            migrateFactoryDefaultWallpaperForSwift(wallPaper, isSwiftPresentation, isDarkTheme) :
            wallPaper
    };
}
function getWallPaperUrl(wallPaper, managers) {
    var _a;
    const colors = getColorsFromWallPaper(wallPaper);
    const slug = wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper.slug;
    const isColorOnly = !!colors && !slug && !((_a = wallPaper.settings) === null || _a === void 0 ? void 0 : _a.intensity);
    if(isColorOnly || !slug) {
        return {urlOrPromise: undefined, isColorOnly};
    }
    // Built-in default pattern is bundled — used on auth screens before managers exist.
    if(slug === DEFAULT_BACKGROUND_SLUG) {
        return {urlOrPromise: 'assets/img/pattern.svg', isColorOnly};
    }
    const settings = wallPaper.settings;
    const urlOrPromise = ChatBackgroundStore.getBackground({
        slug,
        canDownload: !!managers,
        managers,
        appDownloadManager,
        blur: settings && settings.pFlags.blur
    });
    return {urlOrPromise, isColorOnly};
}
function buildContent(layer, resolved, url, width, height) {
    var _a, _b, _c;
    const {wallPaper} = resolved;
    const colors = getColorsFromWallPaper(wallPaper);
    const isPattern = !!((_a = wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper.pFlags) === null || _a === void 0 ? void 0 : _a.pattern);
    const themeName = (_b = resolved.theme) === null || _b === void 0 ? void 0 : _b.name;
    // Two compositing strategies for dark patterns:
    // - Default (mask): pattern canvas painted black with pattern-shape holes, covering most of the gradient.
    //   Only the pattern shape gets the gradient color. Used by `night` (its bright peach/pink/purple gradient
    //   would be too vivid at full opacity — the mask "darkens" the result by black-ing the gaps).
    // - Overlay (Android-faithful): gradient at full opacity, pattern image as a soft-light overlay (with
    //   color invert because the bundled pattern.svg is black-on-transparent and we need light doodles over
    //   the dark gradient). Matches MotionBackgroundDrawable's positive-intensity flow. Used by `tinted` so
    //   its dark navy gradient is actually visible (matches Android Dark Blue's appearance).
    const useOverlayRender = themeName === 'tinted';
    // Tinted forces its rendering parameters from the default tinted wallpaper so picker selections preserve
    // the "Dark Blue" rendering style (overlay + intensity 38) regardless of the picked theme's intensity sign.
    // Picker still controls gradient colors and accent — only the rendering knobs (intensity, isDarkPattern)
    // are held to default tinted's values.
    let intensity = ((_c = wallPaper.settings) === null || _c === void 0 ? void 0 : _c.intensity) && wallPaper.settings.intensity / 100;
    if(useOverlayRender)
        intensity = -0.38;
    const isDarkPattern = useOverlayRender || (!!intensity && intensity < 0);
    let patternCanvas;
    let gradientCanvas;
    let image;
    let patternRenderer;
    let gradientRenderer;
    if(url && isPattern) {
        patternRenderer = ChatBackgroundPatternRenderer.getInstance({
            element: layer,
            url,
            width,
            height,
            mask: isDarkPattern && !useOverlayRender
        });
        patternCanvas = patternRenderer.createCanvas();
        patternCanvas.classList.add(styles.CanvasCommon);
        if(!isDarkPattern || useOverlayRender)
            patternCanvas.classList.add(styles.Blend);
        if(useOverlayRender)
            patternCanvas.classList.add(styles.DarkPatternInvert);
    }
    else if(url) {
        image = document.createElement('img');
        image.classList.add(styles.CanvasCommon);
    }
    if(colors) {
        const created = ChatBackgroundGradientRenderer.create(colors);
        gradientRenderer = created.gradientRenderer;
        gradientCanvas = created.canvas;
        gradientCanvas.classList.add(styles.CanvasCommon, styles.GradientCanvas);
    }
    if(intensity) {
        // Mask path applies opacity to the gradient (so the small visible gradient area in pattern shape
        // is dimmed). Overlay path applies opacity to the pattern overlay (gradient stays full).
        const setOpacityTo = image !== null && image !== void 0 ? image : (isDarkPattern && !useOverlayRender ? gradientCanvas : patternCanvas);
        let opacityMax = Math.abs(intensity) * (isDarkPattern && !useOverlayRender ? .5 : 1);
        if(image)
            opacityMax = Math.max(0.3, 1 - intensity);
        else if(isDarkPattern && !useOverlayRender)
            opacityMax = Math.max(0.3, opacityMax);
        setOpacityTo === null || setOpacityTo === void 0 ? void 0 : setOpacityTo.style.setProperty('--opacity-max', '' + opacityMax);
    }
    const readyPromise = new Promise((resolve) => {
        if(patternRenderer && patternCanvas) {
            patternRenderer.renderToCanvas(patternCanvas).then(() => resolve());
        }
        else if(image && url) {
            renderImageFromUrl(image, url, () => resolve(), false);
        }
        else {
            resolve();
        }
    });
    return {
        resolved,
        isPattern,
        isDarkPattern,
        isTinted: useOverlayRender,
        patternRenderer,
        patternCanvas,
        gradientRenderer,
        gradientCanvas,
        image,
        readyPromise
    };
}
/** Releases renderers attached to a built-but-not-mounted content (used when an effect run is superseded). */
function disposeBuilt(built) {
    if(built.patternRenderer && built.patternCanvas)
        built.patternRenderer.cleanup(built.patternCanvas);
    if(built.gradientRenderer)
        built.gradientRenderer.cleanup();
}
/** Moves a built content into a slot's DOM, taking ownership of its renderers. */
function attachBuiltToSlot(slot, built) {
    slot.el.classList.toggle(styles.IsPattern, built.isPattern);
    slot.el.classList.toggle(styles.IsImage, !!built.image);
    slot.el.classList.toggle(styles.IsTinted, built.isTinted);
    if(built.gradientCanvas)
        slot.el.append(built.gradientCanvas);
    if(built.patternCanvas)
        slot.el.append(built.patternCanvas);
    if(built.image)
        slot.el.append(built.image);
    slot.appliedTheme = built.resolved.theme;
    slot.appliedWallPaper = built.resolved.wallPaper;
    slot.gradientRenderer = built.gradientRenderer;
    slot.patternRenderer = built.patternRenderer;
    slot.gradientCanvas = built.gradientCanvas;
    slot.patternCanvas = built.patternCanvas;
    slot.image = built.image;
}
function clearSlot(slot) {
    if(slot.patternRenderer && slot.patternCanvas) {
        slot.patternRenderer.cleanup(slot.patternCanvas);
    }
    if(slot.gradientRenderer) {
        slot.gradientRenderer.cleanup();
    }
    while(slot.el.firstChild)
        slot.el.removeChild(slot.el.firstChild);
    slot.appliedTheme = undefined;
    slot.appliedWallPaper = undefined;
    slot.gradientRenderer = undefined;
    slot.patternRenderer = undefined;
    slot.gradientCanvas = undefined;
    slot.patternCanvas = undefined;
    slot.image = undefined;
}
function transitionClassFor(transition) {
    switch(transition) {
        case 'fade': return styles.SlotFade;
        case 'crossfade-forwards': return styles.SlotCrossfadeForwards;
        case 'crossfade-backwards': return styles.SlotCrossfadeBackwards;
        default: return undefined;
    }
}
function resolveTransition(requested, cached, hadPrevious) {
    // First-ever bg, or caller didn't override: cache hit → instant, miss → fade.
    if(!hadPrevious || !requested || requested === 'auto') {
        return cached ? 'instant' : 'fade';
    }
    return requested;
}
function computeHighlightingHsla(built) {
    if(!built.gradientCanvas && !built.image)
        return;
    const pixel = built.image ? averageColorFromImage(built.image) : averageColorFromCanvas(built.gradientCanvas);
    return highlightingColor(Array.from(pixel));
}
function createSlotEl() {
    const el = document.createElement('div');
    el.classList.add(styles.Slot);
    return el;
}
export function createChatBackground(initialProps = {}) {
    const layer = document.createElement('div');
    let props = initialProps;
    // Two double-buffered slots: `visibleSlot` is what the user currently sees, `stagingSlot` is
    // where the next bg is built. After the transition completes their roles swap.
    let visibleSlot = {el: createSlotEl()};
    let stagingSlot = {el: createSlotEl()};
    // Monotonic counter — each update claims one. If a later update starts before this one
    // finishes (e.g. props change during async URL load), the older one aborts at its next checkpoint.
    let tempId = 0;
    let swapVersion = 0;
    const cancelSlotTransitionEnd = (slot) => {
        if(slot.onTransitionEnd) {
            slot.el.removeEventListener('transitionend', slot.onTransitionEnd);
            slot.onTransitionEnd = undefined;
        }
    };
    const onResize = () => ChatBackgroundPatternRenderer.resizeInstancesOf(layer);
    layer.append(visibleSlot.el, stagingSlot.el);
    window.addEventListener('resize', onResize);
    /** Promotes `stagingSlot` to visible and demotes `visibleSlot`, then swaps the references. */
    const presentStagingSlot = (transition) => {
        const mySwapVersion = ++swapVersion;
        const incoming = stagingSlot;
        const outgoing = visibleSlot;
        cancelSlotTransitionEnd(incoming);
        cancelSlotTransitionEnd(outgoing);
        incoming.el.classList.remove(...FADE_TRANSITION_CLASSES);
        outgoing.el.classList.remove(...FADE_TRANSITION_CLASSES);
        const transitionClass = transitionClassFor(transition);
        if(transitionClass) {
            incoming.el.classList.add(transitionClass);
            outgoing.el.classList.add(transitionClass);
        }
        if(transition === 'instant') {
            incoming.el.classList.add(styles.SlotActive);
            outgoing.el.classList.remove(styles.SlotActive);
            [visibleSlot, stagingSlot] = [incoming, outgoing];
            clearSlot(stagingSlot);
            return;
        }
        // Force reflow so the just-added transition class kicks in cleanly.
        void incoming.el.offsetWidth;
        incoming.el.classList.add(styles.SlotActive);
        // For plain fade we keep the outgoing slot at opacity 1 underneath (new layer fades in over it).
        // For crossfades the outgoing actively fades out.
        // if(transition !== 'fade') {
        outgoing.el.classList.remove(styles.SlotActive);
        // }
        [visibleSlot, stagingSlot] = [incoming, outgoing];
        const demotedSlot = stagingSlot;
        if(demotedSlot.appliedWallPaper) {
            const onTransitionEnd = (event) => {
                if(event.target !== demotedSlot.el) {
                    return;
                }
                cancelSlotTransitionEnd(demotedSlot);
                if(mySwapVersion !== swapVersion || demotedSlot !== stagingSlot) {
                    return;
                }
                demotedSlot.el.classList.remove(styles.SlotActive);
                clearSlot(demotedSlot);
            };
            demotedSlot.onTransitionEnd = onTransitionEnd;
            demotedSlot.el.addEventListener('transitionend', onTransitionEnd);
        }
    };
    const renderBackground = async(renderProps) => {
        const {theme: propTheme, wallPaper: propWallPaper, peerId: propPeerId} = renderProps;
        const myTempId = ++tempId;
        const ctl = renderProps.themeController ?? themeControllerSingleton;
        const mgrs = renderProps.managers ?? rootScope.managers;
        // Resolve theme/wallPaper from peer profile if caller passed only peerId.
        let theme = propTheme;
        let wallPaper = propWallPaper;
        if(propPeerId && !theme && !wallPaper && mgrs) {
            const fromPeer = await resolveFromPeer(propPeerId, mgrs);
            if(myTempId !== tempId)
                return;
            theme = fromPeer.theme;
            wallPaper = fromPeer.wallPaper;
        }
        const resolved = resolveBackgroundSync({theme, wallPaper}, ctl);
        if(visibleSlot.appliedTheme === resolved.theme && visibleSlot.appliedWallPaper === resolved.wallPaper) {
            log('same background, skipping');
            renderProps.onCachedStatus?.(true);
            // No DOM change to reveal — the caller will still try to invoke reveal in sync with
            // bubbles mount, so hand them a no-op so they don't have to special-case.
            renderProps.deferReveal?.(noop);
            renderProps.onReady?.();
            return;
        }
        // Load the wallpaper file (may be cached or kick off a download).
        const {urlOrPromise} = getWallPaperUrl(resolved.wallPaper, mgrs);
        let url;
        let cached = true;
        if(urlOrPromise !== undefined) {
            cached = !(urlOrPromise instanceof Promise);
            renderProps.onCachedStatus?.(cached);
            try {
                url = await urlOrPromise;
            }
            catch(err) {
                log.warn('wallpaper load failed', err);
                renderProps.onReady?.();
                return;
            }
            if(myTempId !== tempId)
                return;
        }
        else {
            renderProps.onCachedStatus?.(true);
        }
        // Build canvases/renderers offstage; only mount into the slot once we know we're still current.
        const built = buildContent(
            layer,
            resolved,
            url,
            renderProps.width ?? windowSize.width,
            renderProps.height ?? windowSize.height
        );
        await built.readyPromise;
        if(myTempId !== tempId) {
            disposeBuilt(built);
            return;
        }
        const hadPrevious = !!visibleSlot.appliedWallPaper;
        const transition = resolveTransition(renderProps.transition, cached, hadPrevious);
        clearSlot(stagingSlot);
        attachBuiltToSlot(stagingSlot, built);
        const hsla = computeHighlightingHsla(built);
        if(hsla)
            renderProps.onHighlightColor?.(hsla);
        // Staging slot now holds the new bg, off-screen. Two paths:
        //  - deferReveal: hand the reveal to the caller so they can flip the slot synchronously
        //    in the same JS task as the bubbles mount — no intermediate paint where the new bg
        //    sits behind the old bubbles.
        //  - default: reveal immediately, matching pre-existing behavior for inline previews,
        //    initial mount, theme toggle, etc.
        // `gradientRendererRef` rides inside `reveal` so mirror consumers (folders sidebar
        // canvas) swap their source in the same paint frame as the slot flip — otherwise the
        // sidebar repaints to the new gradient while the chat still shows the old wallpaper.
        const reveal = () => {
            presentStagingSlot(transition);
            // `isDarkMaskPattern`: dark pattern via the mask path (night) — gradient stays bright while
            // the visible chat is darkened by the mask. Tinted (overlay) and light renders show the
            // gradient directly, so their mirror needs no extra darkening.
            renderProps.gradientRendererRef?.(built.gradientRenderer, {
                isDarkMaskPattern: built.isDarkPattern && !built.isTinted
            });
        };
        if(renderProps.deferReveal) {
            renderProps.deferReveal(reveal);
        }
        else {
            reveal();
        }
        renderProps.onReady?.();
    };
    const update = (nextProps = {}) => {
        props = {...props, ...nextProps};
        layer.className = classNames(styles.Layer, props.class);
        return renderBackground({...props});
    };
    const destroy = () => {
        ++tempId;
        ++swapVersion;
        cancelSlotTransitionEnd(visibleSlot);
        cancelSlotTransitionEnd(stagingSlot);
        window.removeEventListener('resize', onResize);
        clearSlot(visibleSlot);
        clearSlot(stagingSlot);
        layer.remove();
    };
    layer.className = classNames(styles.Layer, props.class);
    return {destroy, element: layer, update};
}
/**
 * Page-wide singleton. Lives at module scope, mounts a native background controller into a body-level div.
 *
 * Imperative API surface:
 * - `attach(parent)` — mount the layer (idempotent; default parent is `document.body`).
 * - `setBackground({theme, wallPaper, transition, onCachedStatus})` — drive a new bg, returns a
 *   promise that resolves once the new layer is on screen. Calling again before resolution
 *   resolves the previous promise as superseded.
 * - `getActiveGradientRenderer()` — current gradient renderer (used by send-message animation).
 * - `getReadyPromise()` — promise of the most recent `setBackground` call (or resolved if idle).
 * - `resize()` — re-render pattern at the new layer size.
 */
const appChatBackground = (() => {
    const element = document.createElement('div');
    let props = {};
    const background = createChatBackground();
    element.append(background.element);
    let activeGradientRenderer;
    let activeGradientMeta;
    const gradientRendererListeners = new Set();
    let mounted = false;
    // `pendingResolve` resolves the promise returned from the in-flight setBackground call.
    // Replaced (and called) when a newer setBackground arrives.
    let pendingResolve;
    let latestReady = Promise.resolve();
    // Resolved theme/wallPaper of the render currently in flight (set just before `updateBackground`,
    // cleared on its `onReady`). Lets a duplicate call for the *same* background attach to the
    // in-flight render instead of superseding it — see the in-flight guard in `setBackground`.
    let pendingTheme;
    let pendingWallPaper;
    // Tracks the most-recently-applied (settled) theme/wallPaper so we can short-circuit a
    // setBackground call whose deps match — otherwise the controller would do redundant work.
    let lastAppliedTheme;
    let lastAppliedWallPaper;
    let lastHighlightHsla;
    let hasSettled = false;
    // While the displayed background belongs to an explicit per-chat theme/wallpaper (a chat that
    // pinned its own background) rather than the global theme, `backgroundOwnedByChat` is true and
    // `ownedTheme`/`ownedWallPaper` hold the *raw* opts that established it. The `theme_changed`
    // re-paint below re-publishes those instead of the global theme: a per-chat theme is a stable
    // object across day/night, so re-resolving it picks the new variant — and doing it here (rather
    // than leaving it to the chat's async re-publish) keeps it in sync with the view-transition
    // reveal (themeController awaits getReadyPromise before snapshotting) and beats the global push.
    let backgroundOwnedByChat = false;
    let ownedTheme;
    let ownedWallPaper;
    const attach = (parent = document.body) => {
        if(element.parentElement !== parent) {
            parent.insertBefore(element, parent.firstChild);
        }
        if(mounted)
            return;
        mounted = true;
    };
    const updateBackground = (nextProps) => {
        props = nextProps;
        return background.update({
            ...props,
            gradientRendererRef: (renderer, meta) => {
                activeGradientRenderer = renderer;
                activeGradientMeta = meta;
                for(const listener of gradientRendererListeners)
                    listener(renderer, meta);
            },
            onHighlightColor: (hsla) => {
                lastHighlightHsla = hsla;
                // Always update the global root — the auth shell, sidebars, and any
                // bubble outside an active chat container all read the highlighting
                // color from `:root`. The singleton itself is *not* an ancestor of
                // bubbles, so writing the var on `element` is dead.
                themeControllerSingleton.applyHighlightingColor({hsla});
                // Per-chat handoff: the active Chat passes its container as the
                // target so its bubbles see *its* hsla, not whatever the next chat
                // overwrites on root.
                props.onHighlightColor?.(hsla);
            },
            onCachedStatus: (cached) => props.onCachedStatus?.(cached),
            onReady: () => props.onReady?.()
        });
    };
    const setBackground = (opts = {}) => {
        var _a, _b, _c, _d, _e;
        // Resolve undefined theme/wallPaper to the *current global* theme + wallpaper up front.
        // Most callers (initial load, `appImManager.setBackground`, a chat with no per-peer
        // wallpaper) pass neither and lean on the native controller resolving from the
        // global theme controller. But the short-circuit below keys off these references: the
        // Chat Wallpaper tab mutates the global `themeSettings.wallpaper` and then calls us with
        // no opts, so without resolving here `opts.wallPaper` stays `undefined`, matches the
        // previous `undefined` lastApplied, and we wrongly skip the re-render — the picked
        // wallpaper never shows. Resolving makes the comparison reflect the real background
        // identity (and hands the inner effect a fresh wallPaper reference so it re-fires).
        const {theme: resolvedTheme, wallPaper: resolvedWallPaper} = resolveBackgroundSync({theme: opts.theme, wallPaper: opts.wallPaper}, themeControllerSingleton);
        // Per-chat ownership: an explicit theme that differs from the global one, or an explicit
        // wallpaper. (An undefined theme resolves to the global theme — not per-chat.) Recorded with the
        // raw opts so the `theme_changed` listener re-publishes the chat's own background instead of the
        // global one. Updated on every call so a switch to a non-themed chat (plain `setBackground`)
        // clears it.
        backgroundOwnedByChat = (!!opts.theme && opts.theme !== themeControllerSingleton.getTheme()) || !!opts.wallPaper;
        ownedTheme = opts.theme;
        ownedWallPaper = opts.wallPaper;
        // A render for the *same* resolved background is already in flight. This happens on a theme
        // switch: the `theme_changed` listener re-publishes synchronously and the chat's own
        // useIsNightTheme effect re-publishes the same thing a tick later. Attach to the in-flight
        // render (chain this caller's onReady) instead of superseding it — superseding would resolve
        // the awaited `getReadyPromise()` early and let themeController's view transition snapshot the
        // half-done state, so the background pops in before/after the circular reveal instead of with it.
        // Skipped for `deferReveal` callers (peer changes) — they own the reveal and must run their own
        // render rather than attach to someone else's.
        if(pendingResolve && !opts.deferReveal && pendingTheme === resolvedTheme && pendingWallPaper === resolvedWallPaper) {
            (_a = opts.onCachedStatus) === null || _a === void 0 ? void 0 : _a.call(opts, true);
            if(lastHighlightHsla !== undefined)
                (_b = opts.onHighlightColor) === null || _b === void 0 ? void 0 : _b.call(opts, lastHighlightHsla);
            // Caller just awaits the returned promise; it resolves when the in-flight render's onReady fires.
            return latestReady;
        }
        // Resolve any (different) in-flight promise as superseded so awaiters don't hang.
        pendingResolve === null || pendingResolve === void 0 ? void 0 : pendingResolve();
        let resolve;
        latestReady = new Promise((r) => resolve = r);
        pendingResolve = resolve;
        // The component's effect runs via `on([theme, wallPaper, peerId])` (referential equality).
        // If theme & wallPaper are unchanged the effect won't fire — onReady would never be called
        // and awaiters (e.g. `Chat.finishPeerChange`) would hang. Short-circuit in that case.
        if(hasSettled && lastAppliedTheme === resolvedTheme && lastAppliedWallPaper === resolvedWallPaper) {
            (_c = opts.onCachedStatus) === null || _c === void 0 ? void 0 : _c.call(opts, true);
            // Replay the cached hsla so a returning chat (publishBackground hits the
            // short-circuit) still applies its highlighting color to its container.
            if(lastHighlightHsla !== undefined) {
                (_d = opts.onHighlightColor) === null || _d === void 0 ? void 0 : _d.call(opts, lastHighlightHsla);
            }
            // Hand caller a no-op reveal — they'll invoke it unconditionally in sync with bubbles
            // mount; nothing to flip when bg is unchanged.
            (_e = opts.deferReveal) === null || _e === void 0 ? void 0 : _e.call(opts, noop);
            resolve();
            if(pendingResolve === resolve)
                pendingResolve = undefined;
            return latestReady;
        }
        pendingTheme = resolvedTheme;
        pendingWallPaper = resolvedWallPaper;
        void updateBackground({
            theme: resolvedTheme,
            wallPaper: resolvedWallPaper,
            transition: opts.transition,
            onCachedStatus: opts.onCachedStatus,
            onHighlightColor: opts.onHighlightColor,
            deferReveal: opts.deferReveal,
            onReady: () => {
                hasSettled = true;
                lastAppliedTheme = resolvedTheme;
                lastAppliedWallPaper = resolvedWallPaper;
                // Clear the in-flight marker only if it still points at this render (a newer, different
                // updateBackground may have replaced it).
                if(pendingTheme === resolvedTheme && pendingWallPaper === resolvedWallPaper) {
                    pendingTheme = undefined;
                    pendingWallPaper = undefined;
                }
                resolve();
                if(pendingResolve === resolve)
                    pendingResolve = undefined;
            }
        });
        return latestReady;
    };
    // Re-paint when the global theme switches (day ↔ night). Without this the
    // canvas-based bg would stay frozen, and the dominant code path (auth flow, plus appImManager's
    // own theme_changed handler) calls setBackground without an explicit theme, so
    // none of the deps change. We pass the resolved theme so the wrapper's
    // lastAppliedTheme check sees a fresh reference and lets the effect re-fire.
    //
    // `instant`, not `fade`: theme switches animate via themeController's view transition (a
    // circular color reveal). It awaits this re-render (themeController.getReadyPromise) before
    // snapshotting the new state, so the wallpaper must be fully on-screen — not mid-fade — when
    // captured. A self-fade here would both desync from the reveal and be caught half-done.
    rootScope.addEventListener('theme_changed', () => {
        if(!hasSettled)
            return;
        // When a per-chat-themed chat owns the background, re-publish *its* theme/wallpaper rather than
        // the global one. The per-chat theme object is stable across day/night, so re-resolving it here
        // picks the new variant; doing it synchronously (instead of leaving it to the chat's own async
        // re-publish via useIsNightTheme) keeps the new background in the view-transition snapshot — so
        // it's revealed together with the colour reveal — and beats the racing global push from
        // appImManager. The chat's later useIsNightTheme re-publish then attaches to this in-flight
        // render via the dedup guard above (or short-circuits if it already settled).
        setBackground({
            theme: backgroundOwnedByChat ? ownedTheme : themeControllerSingleton.getTheme(),
            wallPaper: backgroundOwnedByChat ? ownedWallPaper : undefined,
            transition: 'instant'
        });
    });
    // Switching away from Swift must restore the legacy factory wallpaper, while switching back
    // must apply the calm sentinel without touching an explicit per-chat wallpaper.
    rootScope.addEventListener('settings_updated', ({key}) => {
        if(!hasSettled || key !== 'settings.ugram.ux.preset')
            return;
        setBackground({
            theme: backgroundOwnedByChat ? ownedTheme : themeControllerSingleton.getTheme(),
            wallPaper: backgroundOwnedByChat ? ownedWallPaper : undefined,
            transition: 'instant'
        });
    });
    return {
        element,
        attach,
        setBackground,
        getActiveGradientRenderer: () => activeGradientRenderer,
        /**
         * Subscribe to changes of the active gradient renderer (replaced on wallpaper/theme swap).
         * Listener is called with the current renderer immediately on subscribe. Returns an
         * unsubscribe function.
         */
        onActiveGradientRendererChange: (listener) => {
            gradientRendererListeners.add(listener);
            listener(activeGradientRenderer, activeGradientMeta);
            return () => {
                gradientRendererListeners.delete(listener);
            };
        },
        getReadyPromise: () => latestReady,
        resize: () => ChatBackgroundPatternRenderer.resizeInstancesOf(element),
        /**
         * Force a full re-render of the CURRENT background, bypassing the reference-equality
         * short-circuits. Needed after the whole client moves between documents (Document PiP): the
         * canvas / gradient renderer does not survive the cross-window move, so the same bg has to be
         * rebuilt fresh in the now-current document. Cloning the theme yields a new reference so BOTH the
         * wrapper's `lastAppliedTheme` guard and the inner `on([theme, wallPaper, peerId])` effect re-fire.
         */
        reRender: () => setBackground({
            theme: backgroundOwnedByChat ? (ownedTheme && Object.assign({}, ownedTheme)) : Object.assign({}, themeControllerSingleton.getTheme()),
            wallPaper: backgroundOwnedByChat ? ownedWallPaper : undefined,
            transition: 'instant'
        })
    };
})();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.appChatBackground = appChatBackground);
export default appChatBackground;
