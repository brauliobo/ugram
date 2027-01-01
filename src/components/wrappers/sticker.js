import IS_WEBP_SUPPORTED from '@environment/webpSupport';
import { createSvgFromBytes } from '@helpers/bytes/getPathFromBytes';
import deferredPromise from '@helpers/cancellablePromise';
import computeLockColor from '@helpers/computeLockColor';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import createVideo from '@helpers/dom/createVideo';
import renderImageFromUrl, { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import getImageFromStrippedThumb from '@helpers/getImageFromStrippedThumb';
import getPreviewURLFromThumb from '@helpers/getPreviewURLFromThumb';
import makeError from '@helpers/makeError';
import { makeMediaSize } from '@helpers/mediaSize';
import mediaSizes from '@helpers/mediaSizes';
import { isSavingLottiePreview, saveLottiePreview, saveLottiePreviewFromPlayer } from '@helpers/saveLottiePreview';
import sequentialDom from '@helpers/sequentialDom';
import appDownloadManager from '@lib/appDownloadManager';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import webpWorkerController from '@lib/webp/webpWorkerController';
import { getEmojiToneIndex } from '@vendor/emoji';
import animationIntersector from '@components/animationIntersector';
import wrapStickerAnimation from '@components/wrappers/stickerAnimation';
import createStickerAppearance, { onAnimationEnd } from '@components/wrappers/stickerAppearance';
import { isStickerThumbConverted, markStickerThumbConverted, resolveStickerThumbForPreview } from '@components/wrappers/stickerThumbState';
import { PhotoSizeKind } from '@backend/model';
import framesCache from '@helpers/framesCache';
import liteMode from '@helpers/liteMode';
import Icon from '@components/icon';
import { SHOULD_HANDLE_VIDEO_LEAK, attachVideoLeakListeners, leakVideoFallbacks, onVideoLeak } from '@helpers/dom/handleVideoLeak';
import noop from '@helpers/noop';
import { IS_WEBM_SUPPORTED } from '@environment/videoSupport';
import toArray from '@helpers/array/toArray';
import {getMiddleware} from '@helpers/middleware';
import StickerType from '@config/stickerType';
import resolveValue from '@helpers/resolveValue';
import backend from '@backend';
import host from '@/host';
// https://github.com/telegramdesktop/tdesktop/blob/master/Telegram/SourceFiles/history/view/media/history_view_sticker.cpp#L40
export const STICKER_EFFECT_MULTIPLIER = 1 + 0.245 * 2;
const EMOJI_EFFECT_MULTIPLIER = 3;
const UNMOUNT_THUMBS = true;
const locksUrls = {};
export const videosCache = {};
const getThumbFromContainer = (container) => {
    let element = container.firstElementChild;
    if (element && element.classList.contains('premium-sticker-lock')) {
        element = element.nextElementSibling;
    }
    return element;
};
export default async function wrapSticker({ doc, div, middleware, loadStickerMiddleware, lazyLoadQueue, exportLoad, group, play, onlyThumb, emoji, width, height, withThumb, loop, loadPromises, needFadeIn, needUpscale, skipRatio, static: asStatic, fullThumb, isOut, noPremium, withLock, relativeEffect, loopEffect, isCustomEmoji, syncedVideo, liteModeKey, isEffect, textColor, scrollable, showPremiumInfo, useCache, initFrame, keepThumb, noOffscreen, compositorDelivery }) {
        var _b, _c, _d, _e;
        const options = arguments[0];
        div = toArray(div);
        liteModeKey !== null && liteModeKey !== void 0 ? liteModeKey : (liteModeKey = 'stickers_panel');
        if (isCustomEmoji) {
            emoji = doc.stickerEmojiRaw;
        }
        const stickerType = (_b = doc.sticker) !== null && _b !== void 0 ? _b : StickerType.Static;
        if (stickerType === StickerType.Static || (stickerType === StickerType.WebM && !IS_WEBM_SUPPORTED)) {
            asStatic = true;
        }
        if (!width && !height) {
            const sizes = mediaSizes.active;
            const boxSize = emoji ? sizes.emojiSticker : (doc.animated ? sizes.animatedSticker : sizes.staticSticker);
            const size = makeMediaSize(doc.w, doc.h).aspectFitted(boxSize);
            width = size.width;
            height = size.height;
        }
        if (stickerType === StickerType.Lottie) {
            // LottieLoader.loadLottie();
            lottieLoader.loadLottieWorkers();
        }
        div.forEach((div) => {
            div.dataset.docId = '' + doc.id;
            if (emoji) {
                div.dataset.stickerEmoji = emoji;
            }
            // div.dataset.stickerPlay = '' + +(play || false);
            // div.dataset.stickerLoop = '' + +(loop || false);
            div.classList.add('media-sticker-wrapper');
        });
        if (play && liteModeKey && !liteMode.isAvailable(liteModeKey) && !isCustomEmoji && !isEffect) {
            play = false;
            loop = false;
        }
        /* if(stickerType === 3) {
          const videoRes = wrapVideo({
            doc,
            boxWidth: width,
            boxHeight: height,
            container: div,
            group,
            lazyLoadQueue,
            middleware,
            withoutPreloader: true,
            loadPromises,
            noPlayButton: true,
            noInfo: true
          });
      
          if(videoRes.thumb) {
            if(videoRes.thumb.images.thumb) {
              videoRes.thumb.images.thumb.classList.add('media-sticker', 'thumbnail');
            }
      
            if(videoRes.thumb.images.full) {
              videoRes.thumb.images.full.classList.add('media-sticker');
            }
          }
      
          return videoRes.loadPromise;
        } */
        // console.log('wrap sticker', doc, div, onlyThumb);
        let cacheContext;
        const getCacheContext = (type = cacheContext === null || cacheContext === void 0 ? void 0 : cacheContext.type) => {
            return cacheContext = host.caches.peekThumbContext(doc, type);
        };
        const isAnimated = !asStatic && (stickerType === StickerType.Lottie || stickerType === StickerType.WebM);
        const effectThumb = backend.model.media.stickerEffectThumb(doc);
        if (isOut !== undefined && effectThumb && !isOut) {
            div.forEach((div) => div.classList.add('reflect-x'));
        }
        const willHaveLock = effectThumb && withLock;
        if (willHaveLock) {
            const lockUrl = locksUrls[doc.id];
            div.forEach((div) => {
                div.classList.add('is-premium-sticker');
                div.append(Icon('premium_lock', 'premium-sticker-lock'));
                lockUrl && div.style.setProperty('--lock-url', `url(${lockUrl})`);
            });
        }
        if (asStatic && stickerType !== StickerType.Static) {
            const thumb = backend.model.media.choosePhotoSize(doc, width, height, false);
            getCacheContext(thumb.type);
        }
        else {
            getCacheContext(fullThumb === null || fullThumb === void 0 ? void 0 : fullThumb.type);
        }
        if (!backend.model.media.isCustomEmojiTextColor(doc)) {
            textColor = undefined;
        }
        else if (!textColor) {
            textColor = 'primary-text-color';
        }
        const toneIndex = emoji && !isCustomEmoji ? getEmojiToneIndex(emoji) : -1;
        const lottieCachedThumbToneIndex = toneIndex === -1 ? (_c = resolveValue(textColor)) !== null && _c !== void 0 ? _c : toneIndex : toneIndex;
        const downloaded = cacheContext.downloaded && !needFadeIn;
        const isThumbNeededForType = isAnimated;
        const lottieCachedThumb = stickerType === StickerType.Lottie || stickerType === StickerType.WebM ? host.caches.peekStickerThumb(doc.id, lottieCachedThumbToneIndex) : undefined;
        const ret = {
            render: undefined,
            load: undefined,
            width,
            height,
            downloaded
        };
        let loadThumbPromise = deferredPromise();
        let haveThumbCached = false;
        // per-container appearance controller - the single owner of the thumb/underlay/
        // canvas layering; adopts a previous generation's media as the bottom layer
        // (replacing the old isEmptyContainer occupancy gate) and retires it only under
        // a provably presented upper layer
        const thumbKey = doc.id + '-' + lottieCachedThumbToneIndex;
        const appearances = div.map((container) => createStickerAppearance({
            container,
            thumbKey,
            middleware,
            replacePreviousMedia: !!onlyThumb
        }));
        if ((((_d = doc.thumbs) === null || _d === void 0 ? void 0 : _d.length) ||
            lottieCachedThumb) &&
            (!downloaded ||
                isThumbNeededForType ||
                onlyThumb) &&
            withThumb !== false /*  && doc.thumbs[0]._ !== 'photoSizeEmpty' */) {
            let thumb = lottieCachedThumb || doc.thumbs[0];
            // console.log('wrap sticker', thumb, div);
            if ('url' in thumb) {
                haveThumbCached = true;
                // the cached preview IMAGE loads asynchronously and can lose the race against a
                // warm render - the cell would stay empty until the first frame pops in from
                // nothing. Show the instant vector silhouette meanwhile; the image upgrades it.
                const pathThumb = (_e = doc.thumbs) === null || _e === void 0 ? void 0 : _e.find((t) => { var _a; return backend.model.media.photoSizeKind(t) === PhotoSizeKind.PATH && ((_a = t.bytes) === null || _a === void 0 ? void 0 : _a.length); });
                div.forEach((div, idx) => {
                    if (pathThumb && appearances[idx].canBuildSilhouette()) {
                        const { svg } = createSvgFromBytes(pathThumb.bytes, doc.w, doc.h);
                        appearances[idx].setSilhouette(svg);
                    }
                    const thumbImage = new Image();
                    renderImageFromUrl(thumbImage, thumb.url, () => appearances[idx].upgradeToImage(thumbImage, () => loadThumbPromise.resolve()));
                });
                if (pathThumb) {
                    loadThumbPromise.resolve();
                }
            }
            else if ('bytes' in thumb) {
                if (backend.model.media.photoSizeKind(thumb) === PhotoSizeKind.PATH) {
                    if (!thumb.bytes.length) {
                        thumb = doc.thumbs.find((t) => { var _a; return (_a = t.bytes) === null || _a === void 0 ? void 0 : _a.length; }) || thumb;
                    }
                    const { svg } = createSvgFromBytes(thumb.bytes, doc.w, doc.h);
                    // const defs = document.createElementNS(ns, 'defs');
                    // const linearGradient = document.createElementNS(ns, 'linearGradient');
                    // linearGradient.setAttributeNS(null, 'id', 'g');
                    // linearGradient.setAttributeNS(null, 'x1', '-300%');
                    // linearGradient.setAttributeNS(null, 'x2', '-200%');
                    // linearGradient.setAttributeNS(null, 'y1', '0');
                    // linearGradient.setAttributeNS(null, 'y2', '0');
                    // const stops = [
                    //   ['-10%', '.1'],
                    //   ['30%', '.07'],
                    //   ['70%', '.07'],
                    //   ['110%', '.1']
                    // ].map(([offset, stopOpacity]) => {
                    //   const stop = document.createElementNS(ns, 'stop');
                    //   stop.setAttributeNS(null, 'offset', offset);
                    //   stop.setAttributeNS(null, 'stop-opacity', stopOpacity);
                    //   return stop;
                    // });
                    // const animates = [
                    //   ['-300%', '1200%'],
                    //   ['-200%', '1300%']
                    // ].map(([from, to], idx) => {
                    //   const animate = document.createElementNS(ns, 'animate');
                    //   animate.setAttributeNS(null, 'attributeName', 'x' + (idx + 1));
                    //   animate.setAttributeNS(null, 'from', from);
                    //   animate.setAttributeNS(null, 'to', to);
                    //   animate.setAttributeNS(null, 'dur', '3s');
                    //   animate.setAttributeNS(null, 'repeatCount', 'indefinite');
                    //   return animate;
                    // });
                    // linearGradient.append(...stops, ...animates);
                    // defs.append(linearGradient);
                    // svg.append(defs);
                    // if(liteMode.isAvailable('animations') && !isCustomEmoji) path.setAttributeNS(null, 'fill', 'url(#g)');
                    div.forEach((div, idx) => appearances[idx].setSilhouette(idx > 0 ? svg.cloneNode(true) : svg));
                    haveThumbCached = true;
                    loadThumbPromise.resolve();
                }
                else if (toneIndex <= 0) {
                    const r = () => {
                        const previewThumb = resolveStickerThumbForPreview(doc, thumb);
                        div.forEach((div, idx) => {
                            const thumbImage = new Image();
                            const url = getPreviewURLFromThumb(doc, previewThumb, true);
                            renderImageFromUrl(thumbImage, url, () => appearances[idx].upgradeToImage(thumbImage, () => loadThumbPromise.resolve()), useCache);
                        });
                    };
                    if ((IS_WEBP_SUPPORTED || isStickerThumbConverted(doc) || cacheContext.url) /*  && false */) {
                        haveThumbCached = true;
                        r();
                    }
                    else {
                        haveThumbCached = true;
                        webpWorkerController.convert('main-' + doc.id, thumb.bytes).then((bytes) => {
                            host.caches.saveStrippedThumb(doc.id, bytes);
                            markStickerThumbConverted(doc.id, bytes);
                            if ((middleware && !middleware()) || !appearances[0].canBuildImage()) {
                                loadThumbPromise.resolve();
                                return;
                            }
                            r();
                        }).catch(() => loadThumbPromise.resolve());
                    }
                }
            }
            else if (((stickerType === StickerType.Lottie && toneIndex <= 0) || stickerType === StickerType.WebM) && (withThumb || onlyThumb)) {
                const load = async() => {
                    if (!appearances[0].canBuildImage() || (middleware && !middleware())) {
                        loadThumbPromise.resolve();
                        return;
                    }
                    const r = (thumbImage, url, idx) => {
                        if (!appearances[idx].canBuildImage() || (middleware && !middleware())) {
                            loadThumbPromise.resolve();
                            return;
                        }
                        const upgrade = () => appearances[idx].upgradeToImage(thumbImage, () => loadThumbPromise.resolve());
                        if (!url)
                            upgrade();
                        else
                            renderImageFromUrl(thumbImage, url, upgrade, useCache);
                    };
                    getCacheContext();
                    div.forEach((div, idx) => {
                        if (cacheContext.url) {
                            r(new Image(), cacheContext.url, idx);
                        }
                        else if ('bytes' in thumb) {
                            const res = getImageFromStrippedThumb(doc, thumb, true);
                            res.loadPromise.then(() => r(res.image, '', idx));
                            // return managers.appDocsManager.getThumbURL(doc, thumb as PhotoSize.photoStrippedSize).promise.then(r);
                        }
                        else {
                            appDownloadManager.downloadMediaURL({
                                media: doc,
                                thumb: thumb
                            }).then(async(url) => {
                                return r(new Image(), url, idx);
                            });
                        }
                    });
                };
                if (lazyLoadQueue && onlyThumb) {
                    lazyLoadQueue.push({ div: div[0], load });
                    loadThumbPromise.resolve();
                    return ret;
                }
                else {
                    load();
                    if (thumb.url) {
                        haveThumbCached = true;
                    }
                }
            }
        }
        if (loadPromises && haveThumbCached) {
            loadPromises.push(loadThumbPromise);
        }
        if (onlyThumb /*  || true */) { // for sticker panel
            return ret;
        }
        const middlewareError = makeError('MIDDLEWARE');
        const load = async() => {
            if (middleware && !middleware()) {
                throw middlewareError;
            }
            if (stickerType === StickerType.Lottie && !asStatic) {
                const blob = await appDownloadManager.downloadMedia({ media: doc, queueId: lazyLoadQueue === null || lazyLoadQueue === void 0 ? void 0 : lazyLoadQueue.queueId, thumb: fullThumb });
                if (middleware && !middleware()) {
                    throw middlewareError;
                }
                const animation = await lottieLoader.loadAnimationWorker({
                    container: div[0],
                    loop,
                    autoplay: play,
                    animationData: blob,
                    width,
                    height,
                    name: 'doc' + doc.id,
                    needUpscale,
                    skipRatio,
                    toneIndex,
                    sync: isCustomEmoji,
                    middleware: loadStickerMiddleware !== null && loadStickerMiddleware !== void 0 ? loadStickerMiddleware : middleware,
                    group,
                    liteModeKey: liteModeKey || undefined,
                    textColor: !isCustomEmoji ? resolveValue(textColor) : undefined,
                    initFrame,
                    noOffscreen,
                    compositorDelivery
                });
                // const deferred = deferredPromise<void>();
                const setLockColor = willHaveLock ? () => {
                    var _a;
                    var _b;
                    const apply = (lockUrl) => div.forEach((div) => div.style.setProperty('--lock-url', `url(${lockUrl})`));
                    const cached = locksUrls[doc.id];
                    if (cached) {
                        apply(cached);
                    }
                    else if (animation.offscreen) {
                        animation.exportFrame().then(({ frame }) => {
                            var _a, _b, _c;
                            var _d;
                            apply((_a = locksUrls[_d = doc.id]) !== null && _a !== void 0 ? _a : (locksUrls[_d] = computeLockColor(frame, (_b = animation.canvas[0]) === null || _b === void 0 ? void 0 : _b.dpr)));
                            (_c = frame.close) === null || _c === void 0 ? void 0 : _c.call(frame);
                        }).catch(noop);
                    }
                    else {
                        apply((_a = locksUrls[_b = doc.id]) !== null && _a !== void 0 ? _a : (locksUrls[_b] = computeLockColor(animation.canvas[0])));
                    }
                } : undefined;
                animation.addEventListener('firstFrame', () => {
                    if (withThumb !== false || isCustomEmoji) {
                        saveLottiePreviewFromPlayer(doc, animation, lottieCachedThumbToneIndex);
                    }
                    if (willHaveLock) {
                        setLockColor();
                    }
                    if (!isCustomEmoji) {
                        // animation.canvas/animation.offscreen must be read HERE, at dispatch time:
                        // a failed offscreen load recreates the canvases and flips offscreen=false
                        // (the legacy retry belt) before firstFrame can fire
                        appearances.forEach((appearance, idx) => {
                            appearance.onMediaFirstFrame({ animation, canvas: animation.canvas[idx], needFadeIn });
                        });
                    }
                }, { once: true });
                if (emoji) {
                    backend.stickers.preloadAnimatedEmojiStickerAnimation(emoji);
                }
                options.onLottiePlayer?.(animation);
                return animation;
                // return deferred;
                // await new Promise((resolve) => setTimeout(resolve, 5e3));
            }
            else if (asStatic || stickerType === StickerType.WebM) {
                const isSingleVideo = isAnimated && syncedVideo;
                const cacheName = isSingleVideo ? framesCache.generateName('' + doc.id, 0, 0, undefined, undefined) : undefined;
                const cachePromise = videosCache[cacheName];
                if (cachePromise) {
                    return cachePromise;
                }
                const d = isSingleVideo ? div.slice(0, 1) : div;
                const media = d.map(() => {
                    let media;
                    if (asStatic) {
                        media = new Image();
                    }
                    else {
                        const video = media = createVideo({ middleware });
                        video.muted = true;
                        if (play)
                            video.autoplay = true;
                        if (loop)
                            video.loop = true;
                        video._autoplay = play || false;
                        video._loop = loop || false;
                        if (loop && typeof (loop) === 'number') {
                            let previousTime = 0, playedTimes = 0;
                            function onTimeupdate() {
                                if (previousTime > this.currentTime && ++playedTimes === loop) {
                                    this.autoplay = false;
                                    this.loop = false;
                                    this.pause();
                                    video.removeEventListener('timeupdate', onTimeupdate);
                                }
                                this.timeUpdatedTimes = (this.timeUpdatedTimes || 0) + 1;
                                previousTime = this.currentTime;
                            }
                            video.addEventListener('timeupdate', onTimeupdate);
                            middleware.onClean(() => {
                                video.removeEventListener('timeupdate', onTimeupdate);
                            });
                        }
                    }
                    media.classList.add('media-sticker');
                    return media;
                });
                const thumbImage = div.map((div, idx) => {
                    const thumb = getThumbFromContainer(div);
                    return thumb !== media[idx] && thumb;
                });
                if (needFadeIn !== false) {
                    needFadeIn = (needFadeIn || !downloaded || (asStatic ? thumbImage[0] : (!thumbImage[0] || thumbImage[0].tagName === 'svg'))) && liteMode.isAvailable('animations');
                }
                if (needFadeIn) {
                    media.forEach((media) => media.classList.add('fade-in'));
                }
                const promise = new Promise(async(resolve, reject) => {
                    const r = async() => {
                        if (middleware && !middleware()) {
                            reject(middlewareError);
                            return;
                        }
                        const mediaLength = media.length;
                        const loaded = [];
                        const onLoad = (div, media, thumbImage) => {
                            sequentialDom.mutateElement(div, () => {
                                if (middleware && !middleware()) {
                                    reject(middlewareError);
                                    return;
                                }
                                if (!media) {
                                    if (!isSingleVideo || !isAnimated) {
                                        UNMOUNT_THUMBS && !keepThumb && (thumbImage === null || thumbImage === void 0 ? void 0 : thumbImage.remove());
                                    }
                                    return;
                                }
                                const isVideo = media instanceof HTMLVideoElement;
                                if (isVideo /*  && media.isConnected */) {
                                    // * video sticker can have arbitrary dimensions
                                    const { videoWidth, videoHeight } = media;
                                    const ratio = videoWidth / videoHeight;
                                    let w = width * window.devicePixelRatio;
                                    let h = height * window.devicePixelRatio;
                                    if (ratio < 1) {
                                        w = h * ratio;
                                    }
                                    else {
                                        h = w / ratio;
                                    }
                                    if (!isSavingLottiePreview(doc, toneIndex, w, h)) {
                                        // const perf = performance.now();
                                        const canvas = document.createElement('canvas');
                                        canvas.width = w;
                                        canvas.height = h;
                                        const ctx = canvas.getContext('2d');
                                        ctx.drawImage(media, 0, 0, canvas.width, canvas.height);
                                        saveLottiePreview(doc, canvas, toneIndex);
                                        // console.log('perf', performance.now() - perf);
                                    }
                                }
                                if (isSingleVideo) {
                                    resolve(media);
                                    return;
                                }
                                if (isVideo && SHOULD_HANDLE_VIDEO_LEAK) {
                                    leakVideoFallbacks.set(media, () => {
                                        const reset = () => {
                                            onVideoLeak(media).catch(noop);
                                        };
                                        if (!thumbImage || !(thumbImage instanceof HTMLImageElement)) {
                                            const d = document.createElement('div');
                                            wrapSticker(Object.assign(Object.assign({}, options), { div: d, static: true, exportLoad: undefined, needFadeIn: false, lazyLoadQueue: undefined })).then(({ render }) => {
                                                return render;
                                            }).finally(() => {
                                                sequentialDom.mutateElement(media, () => {
                                                    if (middleware())
                                                        div.append(...Array.from(d.children));
                                                    media.remove();
                                                    reset();
                                                });
                                            });
                                        }
                                        else {
                                            media.replaceWith(thumbImage);
                                            reset();
                                        }
                                    });
                                    if (media.duration < 1 ||
                                        media.getVideoPlaybackQuality().totalVideoFrames < 10) {
                                        const detach = attachVideoLeakListeners(media);
                                        middleware === null || middleware === void 0 ? void 0 : middleware.onClean(detach);
                                    }
                                }
                                div.append(media);
                                if (needFadeIn) {
                                    thumbImage && thumbImage.classList.add('fade-out');
                                    onAnimationEnd(media, () => {
                                        media.classList.remove('fade-in');
                                        UNMOUNT_THUMBS && !keepThumb && (thumbImage === null || thumbImage === void 0 ? void 0 : thumbImage.remove());
                                    }, 400);
                                }
                                else {
                                    UNMOUNT_THUMBS && !keepThumb && (thumbImage === null || thumbImage === void 0 ? void 0 : thumbImage.remove());
                                }
                                if (isAnimated) {
                                    animationIntersector.addAnimation({
                                        animation: media,
                                        observeElement: div,
                                        group,
                                        controlled: middleware,
                                        liteModeKey: liteModeKey || undefined,
                                        type: 'video'
                                    });
                                }
                                if (loaded.push(media) === mediaLength) {
                                    resolve(loaded);
                                }
                            });
                        };
                        getCacheContext();
                        let lastPromise;
                        div.forEach((div, idx) => {
                            const _media = media[idx];
                            const cb = () => onLoad(div, _media, thumbImage[idx]);
                            if (_media)
                                lastPromise = renderImageFromUrlPromise(_media, cacheContext.url, useCache);
                            lastPromise.then(cb);
                        });
                    };
                    getCacheContext();
                    if (cacheContext.url)
                        r();
                    else {
                        let promise;
                        if (stickerType !== StickerType.Static && asStatic) {
                            const thumb = backend.model.media.choosePhotoSize(doc, width, height, false);
                            // promise = managers.appDocsManager.getThumbURL(doc, thumb).promise
                            promise = appDownloadManager.downloadMediaURL({ media: doc, thumb, queueId: lazyLoadQueue === null || lazyLoadQueue === void 0 ? void 0 : lazyLoadQueue.queueId });
                        }
                        else {
                            promise = appDownloadManager.downloadMediaURL({ media: doc, queueId: lazyLoadQueue === null || lazyLoadQueue === void 0 ? void 0 : lazyLoadQueue.queueId });
                        }
                        promise.then(r, reject);
                    }
                });
                if (cacheName) {
                    videosCache[cacheName] = promise;
                    loadStickerMiddleware && promise.finally(() => {
                        if (!loadStickerMiddleware()) {
                            delete videosCache[cacheName];
                        }
                    });
                }
                return promise;
            }
        };
        if (exportLoad && ((exportLoad === 1 && (!downloaded || isAnimated)) || exportLoad === 2)) {
            ret.load = load;
            return ret;
        }
        const loadPromise = lazyLoadQueue && (!downloaded || isAnimated) ?
            (lazyLoadQueue.push({ div: div[0], load }), Promise.resolve()) :
            load();
        if (downloaded && (asStatic /*  || stickerType === 3 */)) {
            loadThumbPromise = loadPromise;
            loadPromises === null || loadPromises === void 0 ? void 0 : loadPromises.push(loadThumbPromise);
        }
        if (stickerType === StickerType.Lottie && effectThumb && isOut !== undefined && !noPremium) {
            attachStickerEffectHandler({
                container: div[0],
                doc,
                middleware,
                isOut,
                width,
                loadPromise,
                relativeEffect,
                loopEffect,
                scrollable,
                showPremiumInfo
            });
        }
        ret.render = loadPromise;
        return ret;
    }
export async function fireStickerEffect({ e, container, doc, middleware, isOut, width, loadPromise, relativeEffect, loopEffect, scrollable, showPremiumInfo }) {
        const isAvailable = liteMode.isAvailable('effects_premiumstickers') || relativeEffect;
        cancelEvent(e);
        if (!e.isTrusted && !isAvailable) {
            return;
        }
        if (container.dataset.playing || !isAvailable) {
            showPremiumInfo === null || showPremiumInfo === void 0 ? void 0 : showPremiumInfo();
            return;
        }
        container.dataset.playing = '1';
        await loadPromise;
        const { animationDiv, stickerPromise } = wrapStickerAnimation({
            doc,
            middleware,
            side: isOut ? 'right' : 'left',
            size: width * STICKER_EFFECT_MULTIPLIER,
            target: container,
            play: true,
            fullThumb: backend.model.media.stickerEffectThumb(doc),
            relativeEffect,
            loopEffect,
            scrollable
        });
        if (isOut !== undefined && !isOut /*  && !relativeEffect */) {
            animationDiv.classList.add('reflect-x');
        }
        stickerPromise.then((player) => {
            player.addEventListener('destroy', () => {
                delete container.dataset.playing;
            });
        });
    }
function attachStickerEffectHandler(options) {
    backend.stickers.preloadSticker(options.doc.id, true);
    const detach = attachClickEvent(options.container, (e) => {
        fireStickerEffect(Object.assign(Object.assign({}, options), { e }));
    });
    options.middleware.onDestroy(detach);
}
const stickerTsxObservers = new WeakMap();

function observeStickerTsxDisconnect(div, onDisconnect) {
    const doc = div.ownerDocument;
    if(!doc) {
        return () => {};
    }
    let state = stickerTsxObservers.get(doc);
    if(!state) {
        const entries = new Set();
        const observer = new MutationObserver(() => {
            for(const entry of Array.from(entries)) {
                if(!entry.wasConnected) {
                    if(entry.div.isConnected) {
                        entry.wasConnected = true;
                    }
                    continue;
                }
                if(!entry.div.isConnected) {
                    entries.delete(entry);
                    entry.onDisconnect();
                }
            }
            if(!entries.size) {
                observer.disconnect();
                stickerTsxObservers.delete(doc);
            }
        });
        observer.observe(doc, {childList: true, subtree: true});
        state = {observer, entries};
        stickerTsxObservers.set(doc, state);
    }
    const entry = {
        div,
        wasConnected: div.isConnected,
        onDisconnect
    };
    state.entries.add(entry);
    return () => {
        state.entries.delete(entry);
        if(!state.entries.size) {
            state.observer.disconnect();
            if(stickerTsxObservers.get(doc) === state) {
                stickerTsxObservers.delete(doc);
            }
        }
    };
}

export function StickerTsx(props) {
    const div = document.createElement('div');
    props.class && div.classList.add(props.class);
    const middleware = getMiddleware();
    if(props.autoStyle) {
        div.style.width = props.width + 'px';
        div.style.height = props.height + 'px';
        div.style.position = 'relative';
    }
    let lastRender = Promise.resolve();
    const render = async(doc) => {
        await lastRender;
        if(!doc || middleware.destroyed)
            return;
        // each generation dies with its middleware: the previous player is removed
        // (lottieLoader's onClean) and its appearance controller disposed; the new
        // wrap adopts the leftover DOM as its bottom layer
        middleware.clean();
        // the clean above makes a superseded in-flight generation's load() throw
        // MIDDLEWARE - catch so the rejection cannot kill the serialized chain
        // (the next run awaits lastRender)
        lastRender = wrapSticker(Object.assign(Object.assign({middleware: middleware.get()}, props.extraOptions), {width: props.width, height: props.height, div, doc})).then((res) => res.render).then((it) => {
            var _a;
            it && ((_a = props.onRender) === null || _a === void 0 ? void 0 : _a.call(props, it));
        }).catch(noop);
    };
    render(props.sticker);
    let stopObserving;
    const dispose = () => {
        stopObserving?.();
        stopObserving = undefined;
        middleware.destroy();
    };
    const parentMiddleware = props.middleware || props.extraOptions?.middleware;
    if(parentMiddleware?.onDestroy) {
        parentMiddleware.onDestroy(dispose);
    } else {
        stopObserving = observeStickerTsxDisconnect(div, dispose);
    }
    div.dispose = dispose;
    if(typeof props.ref === 'function') {
        props.ref(div);
    }
    return div;
}
