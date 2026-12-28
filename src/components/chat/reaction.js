import callbackify from '@helpers/callbackify';
import formatNumber from '@helpers/number/formatNumber';
import getImageFromStrippedThumb from '@helpers/getImageFromStrippedThumb';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import rootScope from '@lib/rootScope';
import SetTransition from '@components/singleTransition';
import StackedAvatars from '@components/stackedAvatars';
import wrapSticker from '@components/wrappers/sticker';
import wrapStickerAnimation, {emojiAnimationContainer} from '@components/wrappers/stickerAnimation';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import { fastRaf } from '@helpers/schedulers';
import throttleWithRaf from '@helpers/schedulers/throttleWithRaf';
import isInDOM from '@helpers/dom/isInDOM';
import windowSize from '@helpers/windowSize';
import clamp from '@helpers/number/clamp';
import { getMiddleware } from '@helpers/middleware';
import liteMode from '@helpers/liteMode';
import appImManager from '@lib/appImManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import CustomEmojiElement from '@lib/customEmoji/element';
import deferredPromise from '@helpers/cancellablePromise';
import noop from '@helpers/noop';
import appDownloadManager from '@lib/appDownloadManager';
import BezierEasing from '@vendor/bezierEasing';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import { savedReactionTags } from '@components/chat/reactions';
import reactionsEqual from '@appManagers/utils/reactions/reactionsEqual';
import { StarsStar } from '@components/popups/stars';
import { Sparkles } from '@components/sparkles';
import { AnimatedCounter } from '@components/animatedCounter';
import getUnsafeRandomInt from '@helpers/number/getUnsafeRandomInt';
import { IS_MOBILE } from '@environment/userAgent';
const CLASS_NAME = 'reaction';
const TAG_NAME = CLASS_NAME + '-element';
export var ReactionLayoutType;
(function (ReactionLayoutType) {
    ReactionLayoutType["Inline"] = "inline";
    ReactionLayoutType["Block"] = "block";
    ReactionLayoutType["Tag"] = "tag";
})(ReactionLayoutType || (ReactionLayoutType = {}));
;
export const REACTIONS_SIZE = {
    [ReactionLayoutType.Inline]: 14,
    [ReactionLayoutType.Block]: 22,
    [ReactionLayoutType.Tag]: 22
};
export const REACTIONS_DISPLAY_COUNTER_AT = {
    [ReactionLayoutType.Inline]: 2,
    [ReactionLayoutType.Block]: 4
};
// tdesktop reaction animation timing constants (ui/effects/reaction_fly_animation.cpp
// & history/view/reactions/history_view_reactions_button.cpp)
export const REACTION_FLY_DURATION = 300;
export const REACTION_ACTIVATE_DURATION = 150;
export const REACTION_MINI_COPIES_COUNT = 7;
export const REACTION_MINI_COPIES_DURATION_MIN = 700;
export const REACTION_MINI_COPIES_DURATION_MAX = 1400;
export const REACTION_MINI_COPIES_SCALE_IN_DURATION = 200;
export const REACTION_MINI_COPIES_SCALE_OUT_DURATION = 200;
export const REACTION_GENERIC_DEFAULT_FPS = 60;
export function computeFlyParabola(from, to, top) {
    const y1 = to - from;
    const y0 = Math.min(0, y1) - top;
    const ratio = y1 ? (y0 / y1) : 0;
    const root = y1 ? Math.sqrt(ratio * (ratio - 1)) : 0;
    const t0 = !y1 ? 0.5 : (y1 > 0 ? (ratio + root) : (ratio - root));
    const a = y1 ? (y1 / (1 - 2 * t0)) : (-4 * y0);
    const b = y1 - a;
    return {a, b};
}
const defaultBezier = (val) => val;
class TransformationComputator {
    constructor(transformation) {
        this.transformation = transformation;
        this.keyframes = this.transformation.k;
        this.keyframeIndex = 0;
        this.nextKeyframe = this.keyframes[this.keyframeIndex];
    }
    withProgress(point) {
        const pointsPlayed = point - this.keyframe.t;
        let pointsProgress = pointsPlayed / (this.nextKeyframe.t - this.keyframe.t);
        const isArrayBeziers = Array.isArray(this.beziers);
        if (!isArrayBeziers) {
            pointsProgress = this.beziers(pointsProgress);
        }
        return this.keyframe.s.map((value, index) => {
            return value + (this.nextKeyframe.s[index] - value) * (isArrayBeziers ? this.beziers[index](pointsProgress) : pointsProgress);
        });
    }
    computeAtPoint(point) {
        if (!this.nextKeyframe) {
            return;
        }
        if (point >= this.nextKeyframe.t) {
            this.keyframe = this.nextKeyframe;
            this.nextKeyframe = this.keyframes[++this.keyframeIndex];
            if (this.keyframe.o && this.keyframe.i) {
                if (!Array.isArray(this.keyframe.o.x)) {
                    // @ts-ignore
                    this.beziers = BezierEasing(this.keyframe.o.x, this.keyframe.o.y, this.keyframe.i.x, this.keyframe.i.y);
                }
                else if (new Set(this.keyframe.o.x).size === 1) {
                    // @ts-ignore
                    this.beziers = BezierEasing(this.keyframe.o.x[0], this.keyframe.o.y[0], this.keyframe.i.x[0], this.keyframe.i.y[0]);
                }
                else {
                    this.beziers = this.keyframe.o.x.map((_, index) => {
                        // @ts-ignore
                        return BezierEasing(this.keyframe.o.x[index], this.keyframe.o.y[index], this.keyframe.i.x[index], this.keyframe.i.y[index]);
                    });
                }
            }
            else {
                this.beziers = defaultBezier;
            }
            if (!this.nextKeyframe || point === this.nextKeyframe.t) {
                return this.keyframe.s;
            }
            else {
                return this.withProgress(point);
            }
        }
        else if (this.keyframe) {
            return this.withProgress(point);
        }
        else { // ! test
            return this.nextKeyframe.s;
        }
    }
}
function computeLayerTransformations(layer) {
    const ks = layer.ks;
    const anchor = ks.a;
    const op = layer.op;
    const layerTransformations = new Array(op - 1);
    const opacityComputator = ks.o && new TransformationComputator(ks.o);
    const translationComputator = ks.p && new TransformationComputator(ks.p);
    const scaleComputator = ks.s && new TransformationComputator(ks.s);
    for (let point = 0; point < op; ++point) {
        if (point < layer.ip) {
            continue;
        }
        const prevTransformations = layerTransformations[point - 1] || {};
        const transformations = {};
        const translation = translationComputator.computeAtPoint(point);
        if (translation) {
            transformations.translation = translation;
            if (anchor) {
                transformations.anchor = anchor.k;
                // transformations.anchor = translation.map((value, index) => {
                //   return anchor.k[index] as number + value;
                // }) as Position;
            }
        }
        else {
            transformations.translation = prevTransformations.translation;
            transformations.anchor = prevTransformations.anchor;
        }
        const scale = scaleComputator.computeAtPoint(point);
        if (scale) {
            transformations.scale = scale;
        }
        else {
            transformations.scale = prevTransformations.scale;
        }
        const opacity = opacityComputator.computeAtPoint(point);
        if (opacity) {
            transformations.opacity = opacity;
        }
        else {
            transformations.opacity = prevTransformations.opacity;
        }
        if (translation || scale || opacity) {
            layerTransformations[point] = transformations;
        }
    }
    return layerTransformations;
}
let reactionGenericPromise;
function loadReactionGeneric() {
    if (reactionGenericPromise) {
        return reactionGenericPromise;
    }
    const url = lottieLoader.makeAssetUrl('ReactionGeneric');
    const promise = reactionGenericPromise = lottieLoader.loadAnimationDataFromURL(url, 'json').then((animationData) => {
        const placeholderLayers = animationData.layers.filter((layer) => layer.nm.startsWith('placeholder_')) /* .slice(0, 1) */;
        const layersPositions = [];
        for (const layer of placeholderLayers) {
            layersPositions.push(computeLayerTransformations(layer));
        }
        return {
            layersPositions,
            ip: animationData.ip || 0,
            op: animationData.op,
            fr: animationData.fr || REACTION_GENERIC_DEFAULT_FPS
        };
    });
    promise.catch(() => {
        if (reactionGenericPromise === promise) {
            reactionGenericPromise = undefined;
        }
    });
    return promise;
}
// Bounded parallel warm-up (tdesktop Strip::loadIcons / preloadAnimationsFor):
// preload reaction around_animation & center_icon in parallel with bounded concurrency
// instead of serializing all 14 strip downloads behind a single 1-by-1 chain.
const WARM_UP_CONCURRENCY = 4;
const warmUpQueue = [];
const warmUpInFlight = new Set();
let warmUpActive = 0;
function pumpWarmUpQueue() {
    while(warmUpActive < WARM_UP_CONCURRENCY && warmUpQueue.length) {
        const doc = warmUpQueue.shift();
        const cacheContext = apiManagerProxy.getCacheContext(doc);
        if(cacheContext.downloaded || cacheContext.url) {
            warmUpInFlight.delete(doc.id);
            continue;
        }
        ++warmUpActive;
        Promise.resolve(appDownloadManager.downloadMediaURL({media: doc}))
            .catch(noop)
            .finally(() => {
                --warmUpActive;
                warmUpInFlight.delete(doc.id);
                pumpWarmUpQueue();
            });
    }
}
function warmUpDownload(doc) {
    if(!doc || warmUpInFlight.has(doc.id)) {
        return;
    }
    const cacheContext = apiManagerProxy.getCacheContext(doc);
    if (cacheContext.downloaded || cacheContext.url) {
        return;
    }
    warmUpInFlight.add(doc.id);
    warmUpQueue.push(doc);
    pumpWarmUpQueue();
}
// * warm up the activation effect while the user is aiming at the reaction,
// * so the click fires the native effect instead of the generic fallback
export function warmUpReactionEffect(availableReaction) {
    if (!liteMode.isAvailable('effects_reactions')) {
        return;
    }
    const docs = [
        availableReaction.around_animation,
        availableReaction.center_icon
    ].filter(Boolean);
    docs.forEach(warmUpDownload);
}
const GENERIC_EFFECT_SIZE = 100;
const GENERIC_EFFECT_STICKER_SIZE = 26;
const FLIGHT_SOURCE_SIZE = 100;
// * resolve a document to render the reaction's first frame from. The user
// * clicked an already-rendered emoji, so SOMETHING is cached - but for a native
// * reaction the menu/picker rendered the appear/select animation, not the
// * canonical center_icon, so naively picking center_icon can hit an uncached doc
// * and the flight gets no source in time. Prefer center_icon (cleanest still),
// * but fall back to whichever of the reaction's docs is already cached so the
// * render is instant; a custom emoji's own doc is always the rendered (cached) one
function getReactionStickerDoc(reaction, managers) {
    if (reaction._ === 'reactionEmoji') {
        return callbackify(apiManagerProxy.getReaction(reaction.emoticon), (availableReaction) => {
            if (!availableReaction) {
                return;
            }
            const candidates = [
                availableReaction.center_icon,
                availableReaction.static_icon,
                availableReaction.select_animation,
                availableReaction.appear_animation
            ].filter(Boolean);
            const cached = candidates.find((doc) => {
                const cacheContext = apiManagerProxy.getCacheContext(doc);
                return cacheContext.downloaded || cacheContext.url;
            });
            return cached || candidates[0];
        });
    }
    else if (reaction._ === 'reactionCustomEmoji') {
        return managers.appEmojiManager.getCustomEmojiDocument(reaction.document_id);
    }
}
function mediaToCanvas(media) {
    let width, height;
    if (media instanceof HTMLVideoElement) {
        width = media.videoWidth;
        height = media.videoHeight;
    }
    else if (media instanceof HTMLImageElement) {
        width = media.naturalWidth;
        height = media.naturalHeight;
    }
    else {
        width = media.width;
        height = media.height;
    }
    if (!width || !height) {
        throw new Error('rendered media has no size');
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(media, 0, 0);
    return normalizeReactionSource(canvas);
}
const REACTION_SOURCE_FILL = .9;
const REACTION_SOURCE_ALPHA_THRESHOLD = 8;
function normalizeReactionSource(canvas) {
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    let left = width, top = height, right = -1, bottom = -1;
    for (let y = 0; y < height; ++y) {
        for (let x = 0; x < width; ++x) {
            if (data[(y * width + x) * 4 + 3] < REACTION_SOURCE_ALPHA_THRESHOLD) {
                continue;
            }
            left = Math.min(left, x);
            top = Math.min(top, y);
            right = Math.max(right, x);
            bottom = Math.max(bottom, y);
        }
    }
    if (right < left || bottom < top) {
        throw new Error('rendered media has no visible pixels');
    }
    const inkWidth = right - left + 1;
    const inkHeight = bottom - top + 1;
    // Keep a small breathing room, but never make an already full-size source
    // smaller. A square output also prevents non-square emoji from stretching
    // when the placeholder fills .reaction-sticker.
    const size = Math.min(Math.max(width, height), Math.ceil(Math.max(inkWidth, inkHeight) / REACTION_SOURCE_FILL));
    const normalized = document.createElement('canvas');
    normalized.width = normalized.height = size;
    normalized.getContext('2d').drawImage(canvas, left, top, inkWidth, inkHeight, Math.round((size - inkWidth) / 2), Math.round((size - inkHeight) / 2), inkWidth, inkHeight);
    return normalized;
}
// * snapshot the clicked element's CURRENT pixels synchronously - an INSTANT
// * flight source so the generic copies fly from frame 0 even before the clean
// * first-frame render is ready (a cold lottie parse can take ~1s, during which
// * the flight would otherwise run to its end empty = "no flying emoji"). The
// * first frame upgrades this as soon as it resolves
function captureClickedSnapshot(container) {
    var _a;
    if (!container) {
        return;
    }
    try {
        let snapshot;
        const media = container instanceof HTMLImageElement || container instanceof HTMLCanvasElement || container instanceof HTMLVideoElement ?
            container :
            Array.from(container.querySelectorAll('canvas, img.media-sticker, video.media-sticker, img.emoji')).find((media) => !media.closest('.hide'));
        if (media) {
            let width, height;
            if (media instanceof HTMLVideoElement) {
                width = media.videoWidth;
                height = media.videoHeight;
            }
            else if (media instanceof HTMLImageElement) {
                width = media.naturalWidth;
                height = media.naturalHeight;
            }
            else {
                width = media.width;
                height = media.height;
            }
            if (!width || !height) {
                return;
            }
            snapshot = document.createElement('canvas');
            snapshot.width = width;
            snapshot.height = height;
            snapshot.getContext('2d').drawImage(media, 0, 0);
        }
        else {
            // * a custom emoji is painted on the shared renderer canvas - copy its region
            const customEmoji = container instanceof CustomEmojiElement ?
                container :
                container.querySelector('custom-emoji-element');
            const rendererCanvas = (_a = customEmoji === null || customEmoji === void 0 ? void 0 : customEmoji.renderer) === null || _a === void 0 ? void 0 : _a.canvas;
            if (!rendererCanvas) {
                return;
            }
            const canvasRect = rendererCanvas.getBoundingClientRect();
            const rect = customEmoji.getBoundingClientRect();
            if (!rect.width || !rect.height || !canvasRect.width || !canvasRect.height) {
                return;
            }
            const scaleX = rendererCanvas.width / canvasRect.width;
            const scaleY = rendererCanvas.height / canvasRect.height;
            snapshot = document.createElement('canvas');
            snapshot.width = Math.max(1, Math.round(rect.width * scaleX));
            snapshot.height = Math.max(1, Math.round(rect.height * scaleY));
            snapshot.getContext('2d').drawImage(rendererCanvas, (rect.left - canvasRect.left) * scaleX, (rect.top - canvasRect.top) * scaleY, snapshot.width, snapshot.height, 0, 0, snapshot.width, snapshot.height);
        }
        // * crop the transparent document/menu padding. Both the optimistic
        // * .reaction-sticker placeholder and the generic flight draw the whole
        // * source canvas, so keeping those margins makes the emoji look too small
        return normalizeReactionSource(snapshot);
    }
    catch (_b) {
        return;
    }
}
// * render the reaction's emoji on its own and freeze it at the FIRST frame - a
// * clean, deterministic source for the generic flight copies and the
// * .reaction-sticker placeholder; unlike a live snapshot it never depends on
// * whatever animation frame the clicked element happened to be on. Rendered
// * from the cached FULL document (play:false → frame 0), NOT static:true - the
// * warm-up downloads the full doc (so it's the cached one), while static would
// * fetch a separate thumb PhotoSize nobody warmed; sampling the player canvas
// * is also decode-safe, unlike reading an <img> right after its load event
function renderReactionFirstFrame(reaction, managers) {
    const middlewareHelper = getMiddleware();
    return Promise.resolve(getReactionStickerDoc(reaction, managers)).then((doc) => {
        if (!doc) {
            throw new Error('no sticker document for the reaction');
        }
        const div = document.createElement('div');
        return wrapSticker({
            div,
            doc,
            width: FLIGHT_SOURCE_SIZE,
            height: FLIGHT_SOURCE_SIZE,
            play: false,
            loop: false,
            withThumb: false,
            needFadeIn: false,
            group: 'none',
            managers,
            middleware: middlewareHelper.get(),
            noOffscreen: true
        }).then(({ render }) => render).then((result) => new Promise((resolve, reject) => {
            const snapshot = (source) => {
                try {
                    const canvas = mediaToCanvas(source);
                    resolve(canvas);
                }
                catch (err) {
                    reject(err);
                }
            };
            // * a lottie/webm renders into a player canvas (frame 0); a static sticker
            // * resolves to its loaded [img]
            if (result instanceof LottiePlayer) {
                let settled = false;
                const cleanup = () => {
                    result.removeEventListener('firstFrame', onFirstFrame);
                    result.removeEventListener('error', onError);
                    result.removeEventListener('destroy', onDestroy);
                };
                const onFirstFrame = () => {
                    if (settled) {
                        return;
                    }
                    settled = true;
                    cleanup();
                    snapshot(result.canvas[0]);
                };
                const onError = (error) => {
                    if (settled) {
                        return;
                    }
                    settled = true;
                    cleanup();
                    reject(error);
                };
                const onDestroy = () => onError(result.error || new Error('reaction first-frame player destroyed'));
                if (result.hasFailed) {
                    onError(result.error);
                }
                else if (result.hasRenderedFirstFrame) {
                    onFirstFrame();
                }
                else {
                    result.addEventListener('firstFrame', onFirstFrame);
                    result.addEventListener('error', onError);
                    result.addEventListener('destroy', onDestroy);
                    result.loadPromise.catch(onError);
                }
            }
            else {
                snapshot((Array.isArray(result) ? result[0] : result) || div.querySelector('img, canvas'));
            }
        }));
    }).finally(() => middlewareHelper.destroy());
}
let stashedFlightSource;
export function stashFlightSource(reaction, container, managers = rootScope.managers) {
    if (!liteMode.isAvailable('effects_reactions') ||
        !reaction ||
        reaction._ === 'reactionEmpty' ||
        reaction._ === 'reactionPaid') {
        return;
    }
    const snapshot = captureClickedSnapshot(container);
    const firstFrame = renderReactionFirstFrame(reaction, managers);
    firstFrame.catch(noop);
    stashedFlightSource = { reaction, snapshot, firstFrame, time: Date.now() };
}
// * peeked, not consumed: both the activation flight and the reaction element
// * placeholder use it; the TTL is what retires it
function peekStashedFlightSource(reaction) {
    const stashed = stashedFlightSource;
    if (!stashed) {
        return;
    }
    if ((Date.now() - stashed.time) > 5e3) {
        stashedFlightSource = undefined;
        return;
    }
    // * compare only the identity fields - the menu and the message reaction
    // * objects come from different sources and can differ in auxiliary keys
    const [a, b] = [stashed.reaction, reaction];
    const same = a._ === b._ && ((a._ === 'reactionEmoji' && a.emoticon === b.emoticon) ||
        (a._ === 'reactionCustomEmoji' && '' + a.document_id === '' + b.document_id));
    if (!same) {
        return;
    }
    return { snapshot: stashed.snapshot, firstFrame: stashed.firstFrame };
}
// * tab-side cache of the next generic animation to play: keeps the worker
// * round-trip off the critical path of an effect activation
let cachedGenericEffect;
function getGenericEffect(managers) {
    const cached = cachedGenericEffect;
    const promise = Promise.resolve(managers.appReactionsManager.getRandomGenericAnimation()).then((doc) => {
        return cachedGenericEffect = doc || cached;
    }, () => cached);
    return cached || promise;
}
// * a generic effect prepared in advance: by the time it has to be played its
// * players are already parsed and have their first frame rendered, so the
// * activation starts instantly; once taken, the next one gets prepared
let preparedGenericEffect;
let preparingGenericEffect = false;
function prepareGenericEffect(managers = rootScope.managers) {
    if (preparingGenericEffect || preparedGenericEffect || !liteMode.isAvailable('effects_reactions')) {
        return;
    }
    preparingGenericEffect = true;
    Promise.resolve(getGenericEffect(managers)).then(async(doc) => {
        if (!doc) {
            return;
        }
        const [blob] = await Promise.all([
            appDownloadManager.downloadMedia({ media: doc }),
            // * marks the cache context so the doc is considered loaded everywhere
            appDownloadManager.downloadMediaURL({ media: doc }).then(noop, noop)
        ]);
        const players = [];
        let cancelled = false;
        const makePlayer = async(width, loop) => {
            const player = await lottieLoader.loadAnimationWorker({
                container: document.createElement('div'),
                animationData: blob,
                autoplay: false,
                loop,
                width,
                height: width,
                name: 'doc' + doc.id,
                skipRatio: 1,
                group: 'none',
                noOffscreen: true
            });
            if (cancelled) {
                player.remove();
                throw new Error('generic reaction effect preparation cancelled');
            }
            players.push(player);
            await lottieLoader.waitForFirstFrame(player);
            if (cancelled || !player.hasRenderedFirstFrame) {
                player.remove();
                throw new Error('generic reaction effect did not render its first frame');
            }
            return player;
        };
        try {
            const around = await makePlayer(GENERIC_EFFECT_SIZE, false);
            preparedGenericEffect = {doc, around};
        }
        catch (err) {
            cancelled = true;
            players.forEach((player) => player.remove());
            throw err;
        }
    }).catch(noop).finally(() => {
        preparingGenericEffect = false;
    });
}
function takePreparedGenericEffect(sizes) {
    const prepared = preparedGenericEffect;
    if (!prepared) {
        prepareGenericEffect();
        return;
    }
    if (sizes.genericEffect !== GENERIC_EFFECT_STICKER_SIZE || sizes.genericEffectSize !== GENERIC_EFFECT_SIZE) {
        return;
    }
    preparedGenericEffect = undefined;
    prepareGenericEffect();
    return prepared;
}
export function warmUpGenericEffectAssets(managers = rootScope.managers) {
    if (!liteMode.isAvailable('effects_reactions')) {
        return;
    }
    loadReactionGeneric().catch(noop);
    prepareGenericEffect(managers);
}
rootScope.addEventListener('user_auth', () => {
    setTimeout(() => warmUpGenericEffectAssets(), 5e3);
});
export default class ReactionElement extends HTMLElement {
    constructor() {
        super();
        this.classList.add(CLASS_NAME);
        this.managers = rootScope.managers;
    }
    get reactionCount() {
        return this._reactionCount;
    }
    set reactionCount(reactionCount) {
        this._reactionCount = reactionCount;
    }
    get count() {
        return this.reactionCount.count;
    }
    init(type, middleware) {
        this.type = type;
        this.classList.add(CLASS_NAME + '-' + type);
        this.classList.toggle(CLASS_NAME + '-like-block', type === ReactionLayoutType.Block || type === ReactionLayoutType.Tag);
        this.middleware = middleware;
        if (type === ReactionLayoutType.Tag) {
            // this.insertAdjacentHTML('beforeend', `
            //   <svg class="reaction-tag-svg" width="43" height="30" viewBox="0 0 43 30" xmlns="http://www.w3.org/2000/svg">
            //     <path class="reaction-tag-svg-path" d="M40.8317 12.0432L34.9967 4.08636C33.1129 1.51761 30.1181 0 26.9326 0H7C3.13401 0 0 3.13401 0 7V23C0 26.866 3.13401 30 7 30H26.9326C30.1181 30 33.1129 28.4824 34.9967 25.9136L40.8317 17.9568C42.1223 16.1969 42.1223 13.8031 40.8317 12.0432Z" />
            //     <circle class="reaction-tag-svg-circle" cx="34" cy="15" r="3" />
            //   </svg>
            // `);
            this.insertAdjacentHTML('beforeend', `
        <div class="reaction-tag-background"></div>
        <svg class="reaction-tag-svg" width="43" height="30" viewBox="0 0 43 30" xmlns="http://www.w3.org/2000/svg">
          <path class="reaction-tag-svg-path" d="M40.8317 12.0432L34.9967 4.08636C33.1129 1.51761 30.1181 0 26.9326 0H7C3.13401 0 0 3.13401 0 7V23C0 26.866 3.13401 30 7 30H26.9326C30.1181 30 33.1129 28.4824 34.9967 25.9136L40.8317 17.9568C42.1223 16.1969 42.1223 13.8031 40.8317 12.0432Z" />
        </svg>
        <div class="reaction-tag-dot"></div>
      `);
        }
    }
    setCanRenderAvatars(canRenderAvatars) {
        this.canRenderAvatars = canRenderAvatars;
    }
    render(doNotRenderSticker) {
        const hadStickerContainer = !!this.stickerContainer;
        if (!hadStickerContainer) {
            this.stickerContainer = document.createElement('div');
            this.stickerContainer.classList.add(CLASS_NAME + '-sticker');
            this.append(this.stickerContainer);
        }
        if (!doNotRenderSticker) {
            this.renderStickerPlaceholder();
        }
        if (hadStickerContainer) {
            return this.customEmojiElement;
        }
        const reactionCount = this.reactionCount;
        if (doNotRenderSticker || hadStickerContainer) {
            return;
        }
        const reaction = reactionCount.reaction;
        if (reaction._ === 'reactionEmoji') {
            const availableReaction = apiManagerProxy.getReaction(reaction.emoticon);
            return callbackify(availableReaction, (availableReaction) => {
                var _a;
                if (!availableReaction.center_icon) {
                    this.stickerContainer.classList.add('is-static');
                }
                else {
                    this.stickerContainer.classList.add('is-regular');
                }
                if (availableReaction.pFlags.inactive) {
                    this.classList.add('is-inactive');
                }
                const doc = (_a = availableReaction.center_icon) !== null && _a !== void 0 ? _a : availableReaction.static_icon;
                this.renderDoc(doc);
                // customEmojiElement.static = true;
                // customEmojiElement.docId = doc.id;
                // return customEmojiElement;
            });
        }
        else if (reaction._ === 'reactionCustomEmoji') {
            this.stickerContainer.classList.add('is-custom');
            // const wrapped = wrapCustomEmoji({
            //   docIds: [reaction.document_id],
            //   customEmojiSize: makeMediaSize(REACTION_BLOCK_SIZE, REACTION_BLOCK_SIZE)
            // });
            // this.stickerContainer.append(wrapped);
            if (!this.customEmojiElement) {
                this.customEmojiElement = CustomEmojiElement.create();
                const wrapPromise = this.wrapStickerPromise = this.customEmojiElement.readyPromise = deferredPromise();
                this.wrapStickerPromise.finally(() => {
                    if (this.wrapStickerPromise === wrapPromise) {
                        this.wrapStickerPromise = undefined;
                    }
                }).catch(noop);
                this.stickerContainer.append(this.customEmojiElement);
                // * the renderer paints outside of the container - the placeholder
                // * has to be retired by the ready signal, not by the observer
                wrapPromise.then(() => this.maybeRemoveStickerPlaceholder(), noop);
            }
            this.customEmojiElement.docId = reaction.document_id;
            return this.customEmojiElement;
        }
        else if (reaction._ === 'reactionPaid') {
            this.classList.add('is-paid');
            if (!IS_MOBILE)
                this.append(Sparkles({ mode: 'button', isDiv: true }));
            this.stickerContainer.append(StarsStar());
        }
    }
    setPaidReactionCounter(count) {
        if (!this.paidReactionCounter) {
            this.paidReactionCounter = new AnimatedCounter({
                reverse: false,
                prefix: '+',
                calculateWidth: true
                // calculateWidth: (text) => {
                //   return getTextWidth(text, `400 24 ${customProperties.getProperty('font-rounded')}`) * 1.5;
                // }
            });
            this.paidReactionCounter.container.classList.add('reaction-paid-counter');
            this.append(this.paidReactionCounter.container);
            this.paidReactionCounter.setCount(count, true);
        }
        else {
            this.paidReactionCounter.setCount(count);
        }
    }
    destroyPaidReactionCounter() {
        if (this.paidReactionCounter) {
            const { container } = this.paidReactionCounter;
            this.paidReactionCounter = undefined;
            setTimeout(() => {
                container.remove();
            }, 300);
        }
    }
    renderDoc(doc) {
        const size = REACTIONS_SIZE[this.type];
        const wrapPromise = this.wrapStickerPromise = wrapSticker({
            div: this.stickerContainer,
            doc,
            width: size,
            height: size,
            static: true,
            managers: this.managers,
            middleware: this.middleware,
            needFadeIn: false
        }).then(({ render }) => render).finally(() => {
            if (this.wrapStickerPromise === wrapPromise) {
                this.wrapStickerPromise = undefined;
            }
        });
    }
    // * the sticker may take a while to download - show the snapshot of what
    // * the user has clicked in the panel and remove it ONLY when the real
    // * media is actually in place (render promises can settle early, e.g.
    // * when the optimistic element gets replaced by the server echo)
    renderStickerPlaceholder() {
        var _a;
        const reaction = (_a = this.reactionCount) === null || _a === void 0 ? void 0 : _a.reaction;
        if (this.stickerPlaceholderCleanup || this.stickerPlaceholderPending || !this.stickerContainer || !reaction) {
            return;
        }
        if (this.hasRealStickerMedia()) {
            return;
        }
        const stash = peekStashedFlightSource(reaction);
        if (!stash) {
            return;
        }
        let placeholder;
        const mount = (source) => {
            var _a;
            if (!source || !this.middleware() || this.stickerPlaceholderCleanup || !this.stickerContainer || this.hasRealStickerMedia()) {
                return;
            }
            placeholder = document.createElement('canvas');
            placeholder.width = source.width;
            placeholder.height = source.height;
            placeholder.getContext('2d').drawImage(source, 0, 0);
            placeholder.classList.add(CLASS_NAME + '-sticker-placeholder');
            placeholder.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;';
            const prevPosition = this.stickerContainer.style.position;
            this.stickerContainer.style.position = 'relative';
            this.stickerContainer.append(placeholder);
            const observer = new MutationObserver(() => this.maybeRemoveStickerPlaceholder());
            observer.observe(this.stickerContainer, { childList: true, subtree: true });
            const cleanup = () => {
                observer.disconnect();
                placeholder.remove();
                // * restore the inline position we overrode (don't leave .reaction-sticker
                // * permanently position:relative after the placeholder is gone)
                this.stickerContainer.style.position = prevPosition;
                if (this.stickerPlaceholderCleanup === cleanup) {
                    this.stickerPlaceholderCleanup = undefined;
                }
            };
            this.stickerPlaceholderCleanup = cleanup;
            this.middleware.onDestroy(cleanup);
            // * a custom emoji paints on the external shared renderer canvas, so the
            // * MutationObserver never fires for it - retire the placeholder when the
            // * icon's own render settles (also covers a late mount)
            (_a = this.wrapStickerPromise) === null || _a === void 0 ? void 0 : _a.finally(() => this.maybeRemoveStickerPlaceholder()).catch(noop);
        };
        // * INSTANT: mount the clicked-element snapshot so .reaction-sticker fills now
        mount(stash.snapshot);
        // * UPGRADE: swap in the clean first frame (or mount it if there was no
        // * snapshot) once rendered, unless the real media has already arrived
        this.stickerPlaceholderPending = !placeholder;
        stash.firstFrame.then((firstFrame) => {
            this.stickerPlaceholderPending = false;
            if ((placeholder === null || placeholder === void 0 ? void 0 : placeholder.isConnected) && !this.hasRealStickerMedia()) {
                const context = placeholder.getContext('2d');
                context.clearRect(0, 0, placeholder.width, placeholder.height);
                context.drawImage(firstFrame, 0, 0, placeholder.width, placeholder.height);
            }
            else if (!placeholder) {
                mount(firstFrame);
            }
        }, () => {
            this.stickerPlaceholderPending = false;
        });
    }
    hasRealStickerMedia() {
        // * the custom emoji is painted on the shared renderer canvas, its
        // * readiness is signalled by the resolved (and cleared) readyPromise
        if (this.customEmojiElement) {
            return !this.wrapStickerPromise;
        }
        return !!Array.from(this.stickerContainer.querySelectorAll('img.media-sticker, video.media-sticker')).find((media) => !(media instanceof HTMLImageElement) || (media.complete && media.naturalWidth > 0));
    }
    maybeRemoveStickerPlaceholder() {
        if (!this.stickerPlaceholderCleanup || !this.hasRealStickerMedia()) {
            return;
        }
        this.stickerPlaceholderCleanup();
    }
    findTitle() {
        let title;
        if (this.type === ReactionLayoutType.Tag) {
            const tag = savedReactionTags.find((tag) => reactionsEqual(tag.reaction, this.reactionCount.reaction));
            title = tag === null || tag === void 0 ? void 0 : tag.title;
        }
        return title;
    }
    renderCounter(force, title = this.findTitle()) {
        var _a, _b;
        const displayOn = REACTIONS_DISPLAY_COUNTER_AT[this.type];
        if (displayOn === undefined && !force && !title && !this.hasTitle)
            return;
        const reactionCount = this.reactionCount;
        // Empty paid (star) reaction button — show just the star, never a "0" count.
        if (reactionCount.reaction._ === 'reactionPaid' && !reactionCount.count) {
            if ((_a = this.counter) === null || _a === void 0 ? void 0 : _a.parentElement) {
                this.counter.remove();
                this.counter = undefined;
            }
            this.hasTitle = false;
            return;
        }
        let setTitle = false;
        if (force || title || reactionCount.count >= displayOn || (this.type === ReactionLayoutType.Block && !this.canRenderAvatars)) {
            if (!this.counter) {
                this.counter = document.createElement(this.type === ReactionLayoutType.Inline ? 'i' : 'span');
                this.counter.classList.add(CLASS_NAME + '-counter');
            }
            const formatted = formatNumber(reactionCount.count);
            if (title) {
                const span = document.createElement('span');
                span.classList.add(CLASS_NAME + '-counter-title');
                span.append(typeof (title) === 'string' ? wrapEmojiText(title) : title);
                this.counter.replaceChildren(span);
                setTitle = true;
                if (force) {
                    this.counter.append(' ', formatted);
                }
            }
            else if (this.counter.textContent !== formatted) {
                this.counter.textContent = formatted;
            }
            if (!this.counter.parentElement) {
                this.append(this.counter);
            }
        }
        else if ((_b = this.counter) === null || _b === void 0 ? void 0 : _b.parentElement) {
            this.counter.remove();
            this.counter = undefined;
        }
        this.hasTitle = setTitle;
    }
    renderAvatars(recentReactions) {
        if (this.type !== ReactionLayoutType.Block) {
            return;
        }
        if (this.reactionCount.count >= REACTIONS_DISPLAY_COUNTER_AT[this.type] || !this.canRenderAvatars) {
            if (this.stackedAvatars) {
                this.stackedAvatars.container.remove();
                this.stackedAvatars = undefined;
            }
            return;
        }
        if (!this.stackedAvatars) {
            this.stackedAvatars = new StackedAvatars({
                avatarSize: 24,
                middleware: this.middleware
            });
            this.append(this.stackedAvatars.container);
        }
        this.stackedAvatars.render(recentReactions.map((reaction) => getPeerId(reaction.peer_id)));
    }
    setIsChosen(isChosen = this.reactionCount.chosen_order !== undefined) {
        if (this.type === ReactionLayoutType.Inline)
            return;
        const wasChosen = this.classList.contains('is-chosen') && !this.classList.contains('backwards');
        if (wasChosen !== isChosen) {
            SetTransition({
                element: this,
                className: 'is-chosen',
                forwards: isChosen,
                duration: this.isConnected ? REACTION_ACTIVATE_DURATION : 0
            });
        }
    }
    fireAroundAnimation(waitPromise) {
        var _a;
        let add = 0;
        if (this.type === ReactionLayoutType.Inline) {
            add = 14;
        }
        else if (this.type === ReactionLayoutType.Block || this.type === ReactionLayoutType.Tag) {
            add = 18;
        }
        return ReactionElement === null || ReactionElement === void 0 ? void 0 : ReactionElement.fireAroundAnimation({
            waitPromise,
            cache: this,
            middleware: this.middleware,
            reaction: (_a = this.reactionCount) === null || _a === void 0 ? void 0 : _a.reaction,
            stickerContainer: this.stickerContainer,
            managers: this.managers,
            sizes: {
                genericEffect: GENERIC_EFFECT_STICKER_SIZE,
                genericEffectSize: GENERIC_EFFECT_SIZE,
                size: REACTIONS_SIZE[this.type] + add,
                effectSize: 80
            },
            scrollable: appImManager.chat.bubbles.scrollable
        });
    }
    static fireAroundAnimation(options) {
        var _a;
        if (options.cache.hasAroundAnimation || !liteMode.isAvailable('effects_reactions')) {
            return;
        }
        (_a = options.managers) !== null && _a !== void 0 ? _a : (options.managers = rootScope.managers);
        const reaction = options.reaction;
        if (reaction._ === 'reactionEmpty')
            return;
        const onAvailableReaction = ({ availableReaction, genericEffect, sticker, onlyAround, assetName, staticSticker, prepared }) => {
            const size = genericEffect ? options.sizes.genericEffect : options.sizes.size;
            const div = genericEffect ? undefined : document.createElement('div');
            div && div.classList.add(CLASS_NAME + '-sticker-activate');
            const genericEffectSize = options.sizes.genericEffectSize;
            // * every generic flight is masked: the copies are drawn from whatever
            // * source is available right now (live media, a stripped thumb, and
            // * finally the real render once it's loaded) - like the official
            // * clients, the effect never waits for the sticker to download
            const isGenericMasked = !!genericEffect;
            const textColor = options.textColor || 'primary-text-color';
            const aroundParams = {
                doc: genericEffect || (availableReaction === null || availableReaction === void 0 ? void 0 : availableReaction.around_animation),
                size: genericEffect ? genericEffectSize : options.sizes.effectSize,
                target: options.stickerContainer,
                side: 'center',
                skipRatio: 1,
                play: false,
                managers: options.managers,
                middleware: options.middleware,
                scrollable: options.scrollable
            };
            const aroundWrap = assetName ? undefined : wrapStickerAnimation(Object.assign(Object.assign({}, aroundParams), { animation: prepared === null || prepared === void 0 ? void 0 : prepared.around }));
            const aroundResult = assetName ? lottieLoader.loadAnimationAsAsset({
                width: options.sizes.effectSize,
                height: options.sizes.effectSize,
                skipRatio: 1,
                loop: false,
                autoplay: false,
                middleware: options.middleware,
                container: div,
                noCache: true
            }, assetName) : aroundWrap.stickerPromise;
            // * the very same media is already rendered inside the reaction element -
            // * fly it instead of fetching it again
            const liveMediaCandidate = isGenericMasked ? Array.from(options.stickerContainer.querySelectorAll('img.media-sticker, video.media-sticker'))[0] : undefined;
            const liveMaskedMedia = liveMediaCandidate instanceof HTMLVideoElement ||
                ((liveMediaCandidate === null || liveMediaCandidate === void 0 ? void 0 : liveMediaCandidate.complete) && liveMediaCandidate.naturalWidth > 0) ?
                liveMediaCandidate :
                undefined;
            // * the masked generic flight always flies the icon's first frame (a
            // * separate static render) - never a mid-animation frame; the native
            // * effect keeps its animated overlay (offscreen free-run)
            const stickerResult = (!genericEffect || (isGenericMasked && !liveMaskedMedia)) && !onlyAround && wrapSticker({
                div: div || document.createElement('div'),
                doc: sticker || availableReaction.center_icon,
                width: size,
                height: size,
                withThumb: false,
                needUpscale: true,
                play: false,
                skipRatio: 1,
                group: 'none',
                needFadeIn: false,
                managers: options.managers,
                middleware: options.middleware,
                textColor,
                loop: false,
                static: (isGenericMasked || staticSticker) || undefined,
                noOffscreen: isGenericMasked || undefined
            }).then(({ render }) => render);
            return Promise.all([
                genericEffect ? undefined : stickerResult,
                aroundResult,
                genericEffect && loadReactionGeneric(),
                options.waitPromise
            ]).then(([iconPlayer, aroundPlayer, reactionGeneric]) => {
                var _a, _b;
                if (onlyAround) {
                    iconPlayer = aroundPlayer;
                }
                let flightSourcePlayer;
                let flightDiv;
                let flightRafId;
                let onFlightScroll;
                let removed = false;
                const deferred = deferredPromise();
                const remove = () => {
                    if(removed) {
                        return;
                    }
                    removed = true;
                    deferred.resolve();
                    if(flightRafId !== undefined) {
                        cancelAnimationFrame(flightRafId);
                        flightRafId = undefined;
                    }
                    if(onFlightScroll && options.scrollable) {
                        options.scrollable.container.removeEventListener('scroll', onFlightScroll);
                        onFlightScroll = undefined;
                    }
                    flightDiv === null || flightDiv === void 0 ? void 0 : flightDiv.remove();
                    if(iconPlayer && iconPlayer !== aroundPlayer) {
                        iconPlayer.remove();
                    }
                    else if(onlyAround && assetName && iconPlayer) {
                        iconPlayer.remove();
                    }
                    flightSourcePlayer === null || flightSourcePlayer === void 0 ? void 0 : flightSourcePlayer.remove();
                    div === null || div === void 0 ? void 0 : div.remove();
                    options.stickerContainer.classList.remove('has-animation');
                };
                if ((!genericEffect && !iconPlayer) || !aroundPlayer || (genericEffect && !reactionGeneric)) {
                    remove();
                    return deferred;
                }
                const removeOnFrame = () => {
                    fastRaf(remove);
                };
                options.middleware.onDestroy(removeOnFrame);
                if (genericEffect) {
                    // Wall-clock rAF flight matching tdesktop's ReactionFlyAnimation::paintMiniCopies:
                    // drives ReactionGeneric's 7 flying copies directly at its authored 60fps via
                    // performance.now() without spawning a second dummy Lottie worker player.
                    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
                    const newCanvasSize = Math.round(genericEffectSize * dpr);
                    const baseSize = size * dpr;
                    flightDiv = document.createElement('div');
                    flightDiv.classList.add('emoji-animation');
                    flightDiv.style.width = genericEffectSize + 'px';
                    flightDiv.style.height = genericEffectSize + 'px';
                    flightDiv.style.transform = 'scaleX(-1)';
                    const canvas = document.createElement('canvas');
                    canvas.width = newCanvasSize;
                    canvas.height = newCanvasSize;
                    canvas.style.width = '100%';
                    canvas.style.height = '100%';
                    const context = canvas.getContext('2d');
                    flightDiv.append(canvas);
                    const setFlightPosition = () => {
                        if(!isInDOM(options.stickerContainer)) {
                            remove();
                            return false;
                        }
                        const rect = options.stickerContainer.getBoundingClientRect();
                        const x = rect.left + (rect.width - genericEffectSize) / 2;
                        const y = rect.top + (rect.height - genericEffectSize) / 2;
                        if(y <= -genericEffectSize || y >= windowSize.height) {
                            remove();
                            return false;
                        }
                        flightDiv.style.top = y + 'px';
                        flightDiv.style.left = x + 'px';
                        return true;
                    };
                    if(options.scrollable) {
                        onFlightScroll = throttleWithRaf(setFlightPosition);
                        options.scrollable.container.addEventListener('scroll', onFlightScroll);
                    }
                    emojiAnimationContainer.append(flightDiv);
                    // * the effect is not gated on the masked media: it starts right
                    // * away with the best source available and upgrades on the fly -
                    // * live media > stripped thumb placeholder > nothing, then the
                    // * real render replaces the placeholder once it's loaded
                    let maskedMedia;
                    let maskedMediaRank = 0;
                    const setMaskedMedia = (media, rank) => {
                        if (!media || rank <= maskedMediaRank) {
                            return;
                        }
                        try {
                            maskedMedia = mediaToCanvas(media);
                        }
                        catch (_a) {
                            return;
                        }
                        maskedMediaRank = rank;
                    };
                    setMaskedMedia(liveMaskedMedia, 3);
                    // * the clicked emoji: an INSTANT snapshot (rank 2) so copies fly from
                    // * frame 0, upgraded to the clean first-frame render (rank 3) once ready
                    const stash = peekStashedFlightSource(reaction);
                    if (stash) {
                        stash.snapshot && setMaskedMedia(stash.snapshot, 2);
                        stash.firstFrame.then((media) => setMaskedMedia(media, 3), noop);
                    }
                    if (!liveMaskedMedia && liveMediaCandidate instanceof HTMLImageElement) {
                        // * the element's own media is still loading (its fetch started
                        // * earlier than ours) - let it join the flight when it's ready
                        liveMediaCandidate.addEventListener('load', () => {
                            setMaskedMedia(liveMediaCandidate, 2);
                        }, { once: true });
                    }
                    if (!maskedMedia) { // * instant placeholder, zero network
                        const strippedThumb = (_a = sticker.thumbs) === null || _a === void 0 ? void 0 : _a.find((thumb) => thumb._ === 'photoStrippedSize');
                        if ((_b = strippedThumb === null || strippedThumb === void 0 ? void 0 : strippedThumb.bytes) === null || _b === void 0 ? void 0 : _b.length) {
                            const { image, loadPromise } = getImageFromStrippedThumb(sticker, strippedThumb, true);
                            loadPromise.then(() => setMaskedMedia(image, 1)).catch(noop);
                        }
                    }
                    if (stickerResult) {
                        stickerResult.then((result) => {
                            if (result instanceof LottiePlayer) {
                                flightSourcePlayer = result;
                                result.onFirstFrame(() => setMaskedMedia(result.canvas[0], 3));
                            }
                            else {
                                setMaskedMedia(Array.isArray(result) ? result[0] : undefined, 3);
                            }
                        }).catch(noop);
                    }
                    const scale = newCanvasSize / 512;
                    const {layersPositions, ip = 0, op, fr = REACTION_GENERIC_DEFAULT_FPS} = reactionGeneric;
                    const renderGenericFrame = (frameNo) => {
                        context.clearRect(0, 0, newCanvasSize, newCanvasSize);
                        if(!maskedMedia) {
                            return;
                        }
                        const isImageData = maskedMedia instanceof ImageData;
                        for (let i = 0; i < layersPositions.length; ++i) {
                            const frames = layersPositions[i];
                            const transformations = frames[frameNo];
                            if (!transformations) {
                                continue;
                            }
                            let savedContext = false, flippedX = false, flippedY = false;
                            let scaledWidth = baseSize, scaledHeight = baseSize;
                            if (transformations.scale) {
                                const [x, y] = transformations.scale;
                                scaledWidth *= x * 4 / 100;
                                scaledHeight *= y * 4 / 100;
                                flippedX = x < 0;
                                flippedY = y < 0;
                            }
                            let [x, y] = transformations.translation;
                            x = (x + transformations.anchor[0]) * scale - Math.abs(scaledWidth) / 2;
                            y = (y + transformations.anchor[1]) * scale - Math.abs(scaledHeight) / 2;
                            if (flippedX || flippedY) {
                                savedContext = true;
                                context.save();
                                context.scale(flippedX ? -1 : 1, flippedY ? -1 : 1);
                                if (flippedX)
                                    x = -x;
                                if (flippedY)
                                    y = -y;
                            }
                            if (transformations.opacity) {
                                if (!savedContext) {
                                    savedContext = true;
                                    context.save();
                                }
                                context.globalAlpha = transformations.opacity[0] / 100;
                            }
                            if (isImageData) {
                                context.putImageData(maskedMedia, x, y);
                            }
                            else {
                                context.drawImage(maskedMedia, x, y, scaledWidth, scaledHeight);
                            }
                            if (savedContext) {
                                context.restore();
                            }
                        }
                    };
                    aroundPlayer.onFirstFrame(() => {
                        if(removed || !setFlightPosition()) {
                            return;
                        }
                        aroundPlayer.play();
                        const startTime = performance.now();
                        let lastFrameNo = -1;
                        const step = (now) => {
                            if(removed) {
                                return;
                            }
                            const frameNo = Math.floor(ip + ((now - startTime) * fr) / 1000);
                            if(frameNo >= op) {
                                removeOnFrame();
                                return;
                            }
                            if(frameNo !== lastFrameNo) {
                                lastFrameNo = frameNo;
                                renderGenericFrame(frameNo);
                            }
                            flightRafId = requestAnimationFrame(step);
                        };
                        flightRafId = requestAnimationFrame(step);
                    });
                    return deferred;
                }
                iconPlayer.addEventListener('complete', () => {
                    if (options.cache.wrapStickerPromise) {
                        options.cache.wrapStickerPromise.then(removeOnFrame, removeOnFrame);
                    }
                    else {
                        removeOnFrame();
                    }
                }, {once: true});
                iconPlayer.onFirstFrame(() => {
                    if(removed) {
                        return;
                    }
                    // * has-animation hides the sticker (.media-sticker opacity: 0)
                    // * while the activate overlay replaces it - the generic effect has
                    // * no overlay, the sticker must stay visible under the flight
                    if (div) {
                        options.stickerContainer.append(div);
                        options.stickerContainer.classList.add('has-animation');
                    }
                    iconPlayer.play();
                    if(aroundPlayer !== iconPlayer) {
                        aroundPlayer.play();
                    }
                });
                return deferred;
            });
        };
        const onEmoticon = (sticker, emoticon = sticker.stickerEmojiRaw) => {
            return callbackify(apiManagerProxy.getReaction(emoticon), (availableReaction) => {
                var _a;
                const onlyAround = !!sticker;
                let staticSticker;
                if (availableReaction) {
                    const docs = [
                        availableReaction.around_animation,
                        !onlyAround && availableReaction.center_icon
                    ].filter(Boolean);
                    const isEffectLoaded = docs.every((doc) => {
                        const cacheContext = apiManagerProxy.getCacheContext(doc);
                        return !!(cacheContext.downloaded || cacheContext.url);
                    });
                    if (isEffectLoaded || !docs.length) {
                        return onAvailableReaction({ availableReaction, onlyAround });
                    }
                    // * the reaction effect isn't loaded yet - play a generic animation
                    // * instead, but still load the effect to fire it the next time
                    docs.forEach(warmUpDownload);
                    if (!sticker) {
                        sticker = (_a = availableReaction.center_icon) !== null && _a !== void 0 ? _a : availableReaction.static_icon;
                        staticSticker = true;
                    }
                }
                if (!sticker) {
                    return;
                }
                const prepared = takePreparedGenericEffect(options.sizes);
                if (prepared) {
                    return onAvailableReaction({ genericEffect: prepared.doc, sticker, staticSticker, prepared });
                }
                return callbackify(getGenericEffect(options.managers), (genericEffect) => {
                    if (!genericEffect) { // * fallback to the late effect
                        return availableReaction && onAvailableReaction({ availableReaction, onlyAround });
                    }
                    return onAvailableReaction({ genericEffect, sticker, staticSticker });
                });
            });
        };
        let promise;
        if (reaction._ === 'reactionEmoji') {
            promise = Promise.resolve(onEmoticon(undefined, reaction.emoticon));
        }
        else if (reaction._ === 'reactionPaid') {
            promise = Promise.resolve();
            onAvailableReaction({
                onlyAround: true,
                assetName: `StarReactionEffect${getUnsafeRandomInt(1, 3)}`
            });
        }
        else {
            promise = callbackify(options.managers.appEmojiManager.getCustomEmojiDocument(reaction.document_id), (doc) => {
                return onEmoticon(doc);
            });
        }
        options.middleware.onDestroy(() => {
            options.cache.hasAroundAnimation = undefined;
        });
        options.cache.hasAroundAnimation = promise;
        promise.finally(() => {
            if (options.cache.hasAroundAnimation === promise) {
                options.cache.hasAroundAnimation = undefined;
            }
        }).catch(noop);
    }
}
if (!customElements.get(TAG_NAME)) {
    customElements.define(TAG_NAME, ReactionElement);
}
