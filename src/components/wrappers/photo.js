import renderMediaWithFadeIn from '@helpers/dom/renderMediaWithFadeIn';
import sequentialDom from '@helpers/sequentialDom';
import mediaSizes from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import ProgressivePreloader from '@components/preloader';
import blur from '@helpers/blur';
import getMediaThumbIfNeeded from '@helpers/getStrippedThumbIfNeeded';
import setAttachmentSize from '@helpers/setAttachmentSize';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import appDownloadManager from '@lib/appDownloadManager';
import isWebDocument from '@appManagers/utils/webDocs/isWebDocument';
import createVideo from '@helpers/dom/createVideo';
import noop from '@helpers/noop';
import { THUMB_TYPE_FULL } from '@appManagers/constants';
import liteMode from '@helpers/liteMode';
import isWebFileLocation from '@appManagers/utils/webFiles/isWebFileLocation';
import {isObjectURL} from '@helpers/objectUrlUtils';
import apiManagerProxy from '@lib/apiManagerProxy';
export default async function wrapPhoto({ photo, message, container, boxWidth, boxHeight, withTail, isOut, lazyLoadQueue, middleware, size, withoutPreloader, loadPromises, autoDownloadSize, noBlur, noThumb, noFadeIn, blurAfter, managers = rootScope.managers, processUrl, fadeInElement, onRender, onRenderFinish, useBlur, useRenderCache, canHaveVideoPlayer, uploadingFileName }) {
        var _b;
        const ret = {
            loadPromises: {
                thumb: Promise.resolve(),
                full: Promise.resolve()
            },
            images: {
                thumb: null,
                full: null
            },
            preloader: null,
            aspecter: null
        };
        if (!container) {
            withoutPreloader = true;
            lazyLoadQueue = undefined;
        }
        const isWebFile = isWebFileLocation(photo);
        const isDocument = photo._ === 'document';
        const isImageFromDocument = isDocument && photo.mime_type.startsWith('image/') && !size;
        const isWebDoc = isWebDocument(photo);
        if (!(photo.sizes || photo.thumbs) &&
            !isWebDoc &&
            !isImageFromDocument &&
            !isWebFile) {
            if (boxWidth && boxHeight && !size && isDocument) {
                setAttachmentSize({
                    photo,
                    element: container,
                    boxWidth,
                    boxHeight,
                    message: message,
                    canHaveVideoPlayer
                });
            }
            return ret;
        }
        let noAutoDownload = autoDownloadSize === 0;
        if (!size) {
            const mediaSize = photo.type === 'gif' || photo.mime_type === 'image/gif' ? mediaSizes.active.gif : mediaSizes.active.regular;
            if (boxWidth === undefined)
                boxWidth = mediaSize.width;
            if (boxHeight === undefined)
                boxHeight = mediaSize.height;
        }
        container && container.classList.add('media-container');
        let aspecter = container;
        let isFit = true;
        let loadThumbPromise = Promise.resolve();
        let thumbImage;
        // let image: HTMLImageElement;
        let cacheContext;
        // if(withTail) {
        //   image = wrapMediaWithTail(photo, message, container, boxWidth, boxHeight, isOut);
        // } else {
        if (boxWidth && boxHeight && !size && !isWebFile && container) { // !album
            const set = setAttachmentSize({
                photo,
                element: container,
                boxWidth,
                boxHeight,
                message: message,
                photoSize: isImageFromDocument ? {
                    _: 'photoSize',
                    w: photo.w,
                    h: photo.h,
                    size: photo.size,
                    type: THUMB_TYPE_FULL
                } : undefined,
                canHaveVideoPlayer
            });
            size = set.photoSize;
            isFit = set.isFit;
            cacheContext = apiManagerProxy.getCacheContext(photo, size.type);
            if (!isFit && !isWebDoc) {
                aspecter = document.createElement('div');
                aspecter.classList.add('media-container-aspecter', 'has-aspect-ratio');
                aspecter.style.width = set.size.width + 'px';
                aspecter.style.height = set.size.height + 'px';
                if (set.size.width > 0 && set.size.height > 0) {
                    aspecter.style.setProperty('--media-aspecter-ratio', `${set.size.width} / ${set.size.height}`);
                }
                const gotThumb = getMediaThumbIfNeeded({
                    photo,
                    cacheContext,
                    useBlur: useBlur !== undefined ? useBlur : !noBlur,
                    ignoreCache: true,
                    onlyStripped: true
                });
                if (gotThumb) {
                    loadThumbPromise = gotThumb.loadPromise;
                    const thumbImage = gotThumb.image; // local scope
                    thumbImage.classList.add('media-photo');
                    container.append(thumbImage);
                }
                else {
                    const res = await wrapPhoto({
                        container,
                        message,
                        photo,
                        boxWidth: 0,
                        boxHeight: 0,
                        size,
                        lazyLoadQueue,
                        isOut,
                        loadPromises,
                        middleware,
                        withoutPreloader: true,
                        withTail,
                        autoDownloadSize,
                        noBlur,
                        noThumb: true,
                        blurAfter: true,
                        managers
                        // noFadeIn: true
                    });
                    const thumbImage = res.images.full;
                    thumbImage.classList.add('media-photo', 'thumbnail');
                    // container.append(thumbImage);
                }
                container.classList.add('media-container-fitted');
                container.append(aspecter);
            }
        }
        else {
            if (!size && !isWebFile) {
                size = choosePhotoSize(photo, boxWidth, boxHeight, true);
            }
            cacheContext = apiManagerProxy.getCacheContext(photo, size === null || size === void 0 ? void 0 : size.type);
        }
        if (!noThumb && !isWebDoc && !isWebFile && aspecter) {
            const gotThumb = getMediaThumbIfNeeded({
                photo,
                cacheContext,
                useBlur: useBlur !== undefined ? useBlur : !noBlur
            });
            if (gotThumb) {
                loadThumbPromise = Promise.all([loadThumbPromise, gotThumb.loadPromise]);
                ret.loadPromises.thumb = ret.loadPromises.full = loadThumbPromise;
                thumbImage = ret.images.thumb = gotThumb.image;
                thumbImage.classList.add('media-photo');
                aspecter.append(thumbImage);
            }
        }
        // }
        ret.aspecter = aspecter;
        if (((size === null || size === void 0 ? void 0 : size._) === 'photoSizeEmpty' && isDocument) || (size === null || size === void 0 ? void 0 : size.bytes)) {
            return ret;
        }
        let media;
        if ((size === null || size === void 0 ? void 0 : size._) === 'videoSize') {
            media = ret.images.full = createVideo({ middleware });
            media.autoplay = true;
            media.loop = true;
            media.muted = true;
            media.classList.add('media-photo');
        }
        else {
            media = ret.images.full = new Image();
            media.classList.add('media-photo');
        }
        // console.log('wrapPhoto downloaded:', photo, photo.downloaded, container);
        const needFadeIn = (thumbImage || !cacheContext.downloaded) && liteMode.isAvailable('animations') && !noFadeIn;
        let preloader;
        uploadingFileName !== null && uploadingFileName !== void 0 ? uploadingFileName : (uploadingFileName = (_b = message === null || message === void 0 ? void 0 : message.uploadingFileName) === null || _b === void 0 ? void 0 : _b[0]);
        if (!withoutPreloader) {
            if (!cacheContext.downloaded || uploadingFileName) {
                preloader = new ProgressivePreloader({
                    attachMethod: 'prepend',
                    isUpload: !!uploadingFileName
                });
            }
            if (uploadingFileName) { // means upload
                preloader.attachPromise(appDownloadManager.getUpload(uploadingFileName));
                preloader.attach(container);
                noAutoDownload = undefined;
            }
        }
        const getDownloadPromise = () => {
            // const promise = isGif && !size ?
            //   managers.appDocsManager.downloadDoc(photo, /* undefined,  */lazyLoadQueue?.queueId) :
            //   managers.appPhotosManager.preloadPhoto(photo, size, lazyLoadQueue?.queueId, noAutoDownload);
            const haveToDownload = isImageFromDocument && !size;
            const promise = appDownloadManager.downloadMediaURL({
                media: photo,
                thumb: size,
                queueId: lazyLoadQueue && lazyLoadQueue.queueId,
                onlyCache: haveToDownload ? undefined : noAutoDownload
            });
            return promise;
        };
        const renderOnLoad = (url) => {
            return renderMediaWithFadeIn({
                container,
                media,
                url,
                needFadeIn,
                aspecter,
                thumbImage,
                fadeInElement,
                onRender,
                onRenderFinish,
                useRenderCache
            });
        };
        const onLoad = async(url, retried = false) => {
            if(middleware && !middleware())
                return;
            if(processUrl) {
                url = await processUrl(url);
            }
            if(blurAfter) {
                // downscale to a tiny thumbnail before blurring so the upscaled side-fill looks like
                // frosted glass (matches the official clients), instead of a weak blur on the full image
                const result = blur(url, 10, 2, 48);
                return result.promise.then(() => {
                    if(middleware && !middleware()) {
                        return false;
                    }
                    const canvas = result.canvas;
                    if(media && media.classList.length) {
                        canvas.classList.add(...media.classList);
                    }
                    ret.images.full = canvas;
                    const targetFadeInElement = fadeInElement === media || !fadeInElement ? canvas : fadeInElement;
                    if(needFadeIn) {
                        targetFadeInElement.classList.add('fade-in');
                    }
                    return sequentialDom.mutateElement(container, () => {
                        aspecter && aspecter.append(canvas);
                        if(needFadeIn) {
                            onRender && onRender();
                            targetFadeInElement.addEventListener('animationend', () => {
                                sequentialDom.mutate(() => {
                                    targetFadeInElement.classList.remove('fade-in');
                                    thumbImage && thumbImage.remove();
                                    container && container.classList.add('no-background');
                                    onRenderFinish && onRenderFinish();
                                });
                            }, {once: true});
                        }
                        else {
                            thumbImage && thumbImage.remove();
                            container && container.classList.add('no-background');
                            onRender && onRender();
                            onRenderFinish && onRenderFinish();
                        }
                        return true;
                    });
                });
            }
            const rendered = await renderOnLoad(url);
            if(rendered === false && !retried && isObjectURL(url) && (!middleware || middleware())) {
                if(typeof apiManagerProxy.invalidateThumbURL === 'function') {
                    await apiManagerProxy.invalidateThumbURL(photo, size === null || size === void 0 ? void 0 : size.type, url);
                }
                if(middleware && !middleware())
                    return;
                const freshUrl = await getDownloadPromise();
                if(freshUrl && freshUrl !== url) {
                    return onLoad(freshUrl, true);
                }
            }
            return rendered;
        };
        let loadPromise;
        const canAttachPreloader = (!isWebFile &&
            size.w >= 150 &&
            size.h >= 150) || noAutoDownload;
        const load = async() => {
            if (noAutoDownload && !withoutPreloader && preloader) {
                preloader.construct();
                preloader.setManual();
            }
            const promise = getDownloadPromise();
            const cacheContext = apiManagerProxy.getCacheContext(photo, size === null || size === void 0 ? void 0 : size.type);
            if (preloader &&
                !cacheContext.downloaded &&
                !withoutPreloader &&
                canAttachPreloader) {
                preloader.attach(container, false, promise);
            }
            noAutoDownload = undefined;
            const renderPromise = promise.then(onLoad);
            renderPromise.catch(noop);
            return { download: promise, render: renderPromise };
        };
        if (preloader) {
            preloader.setDownloadFunction(load);
        }
        if (cacheContext.downloaded) {
            loadThumbPromise = loadPromise = (await load()).render;
        }
        else {
            if (!lazyLoadQueue)
                loadPromise = (await load()).render;
            /* else if(noAutoDownload) {
              preloader.construct();
              preloader.setManual();
              preloader.attach(container);
            } */ else
                lazyLoadQueue.push({ div: container, load: () => load().then(({ download }) => download) });
        }
        if (loadPromises && loadThumbPromise) {
            loadPromises.push(loadThumbPromise);
        }
        // const perf = performance.now();
        // ! do not uncomment this, won't be able to modify element before the thumb is loaded
        // await loadThumbPromise;
        ret.loadPromises.thumb = loadThumbPromise;
        ret.loadPromises.full = loadPromise || Promise.resolve();
        ret.preloader = preloader;
        // const elapsedTime = performance.now() - perf;
        // if(elapsedTime > 4) {
        //   console.log('wrapping photo thumb time', elapsedTime, photo, size);
        // }
        return ret;
    }
