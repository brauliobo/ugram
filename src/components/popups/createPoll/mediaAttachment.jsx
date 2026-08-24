var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import canVideoBeAnimated from '@appManagers/utils/docs/canVideoBeAnimated';
import { getOverlayRoot } from '@helpers/appWindow';
import { ButtonIconTsx } from '@components/buttonIconTsx';
import { IconTsx } from '@components/iconTsx';
import { MAX_EDITABLE_VIDEO_SIZE } from '@components/mediaEditor/support';
import { ProgressCircleSVG } from '@components/progressCircleSVG';
import { StickerPreview } from '@components/stickerPreview';
import PhotoTsx from '@components/wrappers/photoTsx';
import { animateImageToTarget } from '@helpers/animateImageToTarget';
import deferredPromise from '@helpers/cancellablePromise';
import contextMenuController from '@helpers/contextMenuController';
import { createPosterFromVideo } from '@helpers/createPoster';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import createVideo from '@helpers/dom/createVideo';
import noop from '@helpers/noop';
import { ObjectURLScope } from '@helpers/objectUrl';
import onMediaLoad from '@helpers/onMediaLoad';
import detectVideoHasSound from '@helpers/video/detectVideoHasSound';
import { positionFloatingMenu } from '@helpers/positionMenu';
import pause from '@helpers/schedulers/pause';
import { requestRAF } from '@helpers/solid/requestRAF';
import { subscribeOn } from '@helpers/solid/subscribeOn';
import classNames from '@helpers/string/classNames';
import { wrapAsyncClickHandler } from '@helpers/wrapAsyncClickHandler';
import { useIsCleaned } from '@hooks/useIsCleaned';
import I18n from '@lib/langPack';
import { useHotReloadGuard } from '@lib/solidjs/hotReloadGuard';
import { createEffect, createMemo, createSignal, Match, on, onCleanup, Switch } from 'solid-js';
import { unwrap } from 'solid-js/store';
import { openPollLinkEditorPopup } from '../pollLink';
import styles from './mediaAttachment.module.scss';
import { useStickersDropdown } from './stickersDropdown';
export const MediaAttachment = (props) => {
    var _a, _b, _c, _d;
    const { getFileAndOpenEditor, rootScope, HotReloadGuard } = useHotReloadGuard();
    const supportsMedia = (media) => { var _a; return (_a = props.supportedMediaTypes) === null || _a === void 0 ? void 0 : _a.includes(media); };
    const [img, setImg] = createSignal();
    const [videoPreviewImg, setVideoPreviewImg] = createSignal();
    const [videoEl, setVideoEl] = createSignal();
    const [stickerEl, setStickerEl] = createSignal();
    const [linkEl, setLinkEl] = createSignal();
    const [btn, setBtn] = createSignal();
    const [creatingVideoState, setCreatingVideoState] = createSignal();
    const objectURLs = new ObjectURLScope();
    const isCleaned = useIsCleaned();
    let operationToken = 0;
    let cancelAnimation;
    const getAttachedObjectURLs = () => {
        const attachedMedia = props.attachedMedia;
        if ((attachedMedia === null || attachedMedia === void 0 ? void 0 : attachedMedia.type) === 'photo')
            return [attachedMedia.objectUrl];
        if ((attachedMedia === null || attachedMedia === void 0 ? void 0 : attachedMedia.type) === 'video')
            return [attachedMedia.objectUrl, attachedMedia.thumb.url];
        return [];
    };
    createEffect(on(getAttachedObjectURLs, (urls, previousUrls) => {
        urls.forEach((url) => objectURLs.add(url));
        previousUrls === null || previousUrls === void 0 ? void 0 : previousUrls.forEach((url) => {
            if (!urls.includes(url))
                objectURLs.release(url);
        });
    }));
    const invalidateOperation = () => {
        var _a, _b, _c;
        ++operationToken;
        cancelAnimation === null || cancelAnimation === void 0 ? void 0 : cancelAnimation(true);
        cancelAnimation = undefined;
        const state = creatingVideoState();
        if (state) {
            (_b = (_a = state.editorResult).cancel) === null || _b === void 0 ? void 0 : _b.call(_a);
            (_c = state.editorResult.animatedPreview) === null || _c === void 0 ? void 0 : _c.remove();
            objectURLs.release(state.previewObjectUrl);
            setCreatingVideoState(undefined);
        }
    };
    const startOperation = () => {
        invalidateOperation();
        return operationToken;
    };
    const isOperationCurrent = (token) => token === operationToken && !isCleaned();
    createEffect(on(() => { var _a; return (_a = props.attachedMedia) === null || _a === void 0 ? void 0 : _a.type; }, (type, previousType) => {
        if (type !== undefined || previousType === undefined)
            return;
        invalidateOperation();
    }));
    const setStickersDropdownPivot = useStickersDropdown({
        onStickerClick: ({ docId }) => {
            var _a;
            startOperation();
            (_a = props.onAttach) === null || _a === void 0 ? void 0 : _a.call(props, { type: 'sticker', docId });
        }
    });
    let persistingState;
    onCleanup(() => {
        invalidateOperation();
        persistingState = undefined;
        objectURLs.dispose();
    });
    const isAttachedGIF = () => { var _a; return ((_a = props.attachedMedia) === null || _a === void 0 ? void 0 : _a.type) === 'video' && props.attachedMedia.isAnimated; };
    const acceptMediaTypes = () => {
        const types = [];
        if (supportsMedia('photo'))
            types.push('photo');
        if (supportsMedia('video'))
            types.push('video');
        return types;
    };
    const onChoose = wrapAsyncClickHandler(() => __awaiter(void 0, void 0, void 0, function* () {
        blurActiveElement();
        // there is a dynamic import there
        yield getFileAndOpenEditor({
            canImageResultInGIF: supportsMedia('gif'),
            acceptMediaTypes: acceptMediaTypes(),
            // Videos above the editable size limit are attached directly without going through the editor.
            shouldOpenEditor: (file) => !(file.type.startsWith('video/') && file.size > MAX_EDITABLE_VIDEO_SIZE),
            onSkipEditor: (file) => void attachVideoDirectly(file, startOperation()),
            onFinish: (args) => handleFinish(args.editorResult, args.originalFile, startOperation())
        });
    }));
    const attachVideoDirectly = (file, token) => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const videoObjectUrl = objectURLs.create(file);
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            return;
        }
        const probeVideo = createVideo({});
        probeVideo.src = videoObjectUrl;
        probeVideo.muted = true;
        probeVideo.preload = 'metadata';
        try {
            yield onMediaLoad(probeVideo);
        }
        catch (err) {
            objectURLs.release(videoObjectUrl);
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            return;
        }
        const hasSound = yield detectVideoHasSound(probeVideo).catch(() => true);
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            return;
        }
        const isAnimated = supportsMedia('gif') && canVideoBeAnimated({
            noSound: !hasSound,
            size: file.size,
            isEditingMediaFromAlbum: false
        });
        let poster;
        let thumbUrl;
        try {
            poster = yield createPosterFromVideo(probeVideo);
            thumbUrl = objectURLs.create(poster.blob);
        }
        catch (err) {
            objectURLs.release(videoObjectUrl);
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            objectURLs.release(thumbUrl);
            return;
        }
        const attachedVideo = {
            type: 'video',
            objectUrl: videoObjectUrl,
            blob: file,
            width: probeVideo.videoWidth,
            height: probeVideo.videoHeight,
            duration: probeVideo.duration,
            isAnimated,
            hasSound,
            thumb: {
                url: thumbUrl,
                blob: poster.blob,
                size: poster.size,
                isCover: !isAnimated
            }
        };
        persistingState = undefined;
        (_a = props.onAttach) === null || _a === void 0 ? void 0 : _a.call(props, attachedVideo);
    });
    const onChooseSticker = (pivot) => {
        if (!pivot)
            return;
        blurActiveElement();
        setStickersDropdownPivot(pivot);
    };
    const getAttachedLink = () => { var _a; return ((_a = props.attachedMedia) === null || _a === void 0 ? void 0 : _a.type) === 'link' ? props.attachedMedia : undefined; };
    const resolveLinkPreview = (url, token) => __awaiter(void 0, void 0, void 0, function* () {
        var _a;
        const preview = yield rootScope.managers.appWebPagesManager.getWebPagePreview(url).catch(() => undefined);
        if (!preview || !isOperationCurrent(token))
            return;
        const attachedLink = getAttachedLink();
        if (!attachedLink || attachedLink.url !== url)
            return;
        const canonicalUrl = preview.webpage._ === 'webPage' && preview.webpage.url ? preview.webpage.url : url;
        (_a = props.onAttach) === null || _a === void 0 ? void 0 : _a.call(props, Object.assign(Object.assign({}, attachedLink), { url: canonicalUrl, preview }));
    });
    const onChooseLink = () => {
        var _a;
        blurActiveElement();
        openPollLinkEditorPopup({
            initialUrl: (_a = getAttachedLink()) === null || _a === void 0 ? void 0 : _a.url,
            onClose: props.onLinkPopupClose,
            onSubmit: (url) => {
                var _a;
                const attachedLink = getAttachedLink();
                if ((attachedLink === null || attachedLink === void 0 ? void 0 : attachedLink.url) !== url) {
                    (_a = props.onAttach) === null || _a === void 0 ? void 0 : _a.call(props, { type: 'link', url });
                }
                else if (!attachedLink.preview) {
                    void resolveLinkPreview(url, startOperation());
                }
            }
        }, HotReloadGuard);
    };
    createEffect(on(() => {
        const attachedLink = getAttachedLink();
        return attachedLink && !attachedLink.preview ? attachedLink.url : undefined;
    }, (url) => {
        if (url)
            void resolveLinkPreview(url, startOperation());
    }));
    createEffect(() => {
        var _a;
        const attachedLink = getAttachedLink();
        const webpage = (_a = attachedLink === null || attachedLink === void 0 ? void 0 : attachedLink.preview) === null || _a === void 0 ? void 0 : _a.webpage;
        if (!webpage || webpage._ === 'webPageNotModified' || !webpage.id)
            return;
        const webpageId = webpage.id;
        const refreshPreview = (...args_1) => __awaiter(void 0, [...args_1], void 0, function* (onlyIfResolved = false) {
            var _a, _b;
            const updatedWebPage = yield rootScope.managers.appWebPagesManager.getCachedWebPage(webpageId);
            if (!updatedWebPage || (onlyIfResolved && updatedWebPage._ === 'webPagePending'))
                return;
            const currentLink = getAttachedLink();
            const currentWebPage = (_a = currentLink === null || currentLink === void 0 ? void 0 : currentLink.preview) === null || _a === void 0 ? void 0 : _a.webpage;
            if (!currentWebPage || currentWebPage._ === 'webPageNotModified' || currentWebPage.id !== webpageId)
                return;
            (_b = props.onAttach) === null || _b === void 0 ? void 0 : _b.call(props, Object.assign(Object.assign({}, currentLink), { url: updatedWebPage._ === 'webPage' && updatedWebPage.url ? updatedWebPage.url : currentLink.url, preview: Object.assign(Object.assign({}, currentLink.preview), { webpage: updatedWebPage }) }));
        });
        if (webpage._ === 'webPagePending')
            void refreshPreview(true);
        subscribeOn(rootScope)('webpage_updated', ({ id }) => {
            if (id !== webpageId)
                return;
            void refreshPreview();
        });
    });
    const onEdit = wrapAsyncClickHandler(() => __awaiter(void 0, void 0, void 0, function* () {
        if (!props.attachedMedia || !persistingState)
            return;
        if (props.attachedMedia.type !== 'photo' && props.attachedMedia.type !== 'video')
            return;
        const editingState = persistingState;
        const willAnimateFromVideo = props.attachedMedia.type === 'video';
        const wasInitiallyVideo = editingState.isVideo;
        const sourceEl = willAnimateFromVideo ? videoEl() : img();
        if (!sourceEl)
            return;
        const sourceWidth = willAnimateFromVideo ? sourceEl.videoWidth : sourceEl.naturalWidth;
        const sourceHeight = willAnimateFromVideo ? sourceEl.videoHeight : sourceEl.naturalHeight;
        const { openMediaEditorFromMedia } = yield import('@components/mediaEditor');
        const mediaSrc = objectURLs.create(editingState.initialFile);
        openMediaEditorFromMedia({
            source: sourceEl,
            rect: sourceEl.getBoundingClientRect(),
            animatedCanvasSize: [sourceWidth, sourceHeight],
            mediaType: wasInitiallyVideo ? 'video' : 'image',
            mediaSrc,
            getMediaBlob: () => __awaiter(void 0, void 0, void 0, function* () { return editingState.initialFile; }),
            managers: rootScope.managers,
            onEditFinish: (editorResult) => handleFinish(editorResult, editingState.initialFile, startOperation()),
            editingMediaState: editingState.editingState,
            onClose: () => objectURLs.release(mediaSrc),
            canImageResultInGIF: supportsMedia('gif')
        });
    }));
    const handleFinish = (editorResult, initialFile, token) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d;
        if (editorResult.isVideo) {
            yield handleVideoFinish(editorResult, initialFile, token);
            return;
        }
        let result;
        try {
            result = yield editorResult.getResult();
        }
        catch (err) {
            (_a = editorResult.animatedPreview) === null || _a === void 0 ? void 0 : _a.remove();
            return;
        }
        if (!isOperationCurrent(token)) {
            (_b = editorResult.animatedPreview) === null || _b === void 0 ? void 0 : _b.remove();
            return;
        }
        const url = objectURLs.create(result.blob);
        if (!isOperationCurrent(token)) {
            objectURLs.release(url);
            (_c = editorResult.animatedPreview) === null || _c === void 0 ? void 0 : _c.remove();
            return;
        }
        initialFile !== null && initialFile !== void 0 ? initialFile : (initialFile = persistingState === null || persistingState === void 0 ? void 0 : persistingState.initialFile);
        persistingState = {
            editingState: editorResult.editingMediaState,
            initialFile,
            isVideo: false
        };
        (_d = props.onAttach) === null || _d === void 0 ? void 0 : _d.call(props, {
            type: 'photo',
            objectUrl: url,
            blob: result.blob,
            width: editorResult.width,
            height: editorResult.height
        });
        if (!editorResult.animatedPreview)
            return;
        requestRAF(() => __awaiter(void 0, void 0, void 0, function* () {
            if (!img() || !isOperationCurrent(token)) {
                editorResult.animatedPreview.remove();
                return;
            }
            const { promise, cancel } = animateImageToTarget({
                animatedImg: editorResult.animatedPreview,
                target: img()
            });
            cancelAnimation = cancel;
            yield promise.catch(noop);
            editorResult.animatedPreview.remove();
        }));
    });
    const handleVideoFinish = (editorResult, initialFile, token) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t;
        if (!isOperationCurrent(token)) {
            (_a = editorResult.animatedPreview) === null || _a === void 0 ? void 0 : _a.remove();
            return;
        }
        initialFile !== null && initialFile !== void 0 ? initialFile : (initialFile = persistingState === null || persistingState === void 0 ? void 0 : persistingState.initialFile);
        const isVideo = (_b = persistingState === null || persistingState === void 0 ? void 0 : persistingState.isVideo) !== null && _b !== void 0 ? _b : initialFile === null || initialFile === void 0 ? void 0 : initialFile.type.startsWith('video/');
        const nextPersistingState = {
            editingState: editorResult.editingMediaState,
            initialFile,
            isVideo
        };
        // No-changes path: behave like the photo flow — no creation overlay or progress,
        // animate the preview into the attached <video> slot.
        if (!editorResult.creationProgress) {
            yield handleUnchangedVideoFinish(editorResult, token, nextPersistingState);
            return;
        }
        const previewObjectUrl = objectURLs.create(editorResult.preview);
        if (!isOperationCurrent(token)) {
            objectURLs.release(previewObjectUrl);
            (_c = editorResult.animatedPreview) === null || _c === void 0 ? void 0 : _c.remove();
            return;
        }
        const [progress] = editorResult.creationProgress;
        setCreatingVideoState({
            previewObjectUrl,
            editorResult,
            progress
        });
        // Block submit while video render is in progress.
        (_d = props.onAttach) === null || _d === void 0 ? void 0 : _d.call(props, { type: 'pending' });
        const animateDeferred = deferredPromise();
        if (editorResult.animatedPreview) {
            requestRAF(() => __awaiter(void 0, void 0, void 0, function* () {
                if (!videoPreviewImg() || !isOperationCurrent(token)) {
                    editorResult.animatedPreview.remove();
                    animateDeferred.reject();
                    return;
                }
                const { promise, cancel } = animateImageToTarget({
                    animatedImg: editorResult.animatedPreview,
                    target: videoPreviewImg()
                });
                cancelAnimation = cancel;
                yield promise.catch(() => animateDeferred.reject());
                editorResult.animatedPreview.remove();
                animateDeferred.resolve();
            }));
        }
        else {
            animateDeferred.resolve();
        }
        let resultPayload;
        try {
            resultPayload = yield editorResult.getResult();
            yield animateDeferred;
        }
        catch (err) {
            // Cancelled or failed: revert to nothing attached.
            objectURLs.release(previewObjectUrl);
            if (((_e = creatingVideoState()) === null || _e === void 0 ? void 0 : _e.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            if (isOperationCurrent(token)) {
                (_f = props.onAttach) === null || _f === void 0 ? void 0 : _f.call(props, undefined);
                persistingState = undefined;
            }
            (_g = editorResult.animatedPreview) === null || _g === void 0 ? void 0 : _g.remove();
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(previewObjectUrl);
            if (((_h = creatingVideoState()) === null || _h === void 0 ? void 0 : _h.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            return;
        }
        // Probe the produced video to get dimensions/duration and a thumb if missing.
        const probeVideo = createVideo({});
        const videoObjectUrl = objectURLs.create(resultPayload.blob);
        if (!isOperationCurrent(token)) {
            objectURLs.release(previewObjectUrl);
            objectURLs.release(videoObjectUrl);
            if (((_j = creatingVideoState()) === null || _j === void 0 ? void 0 : _j.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            return;
        }
        probeVideo.src = videoObjectUrl;
        probeVideo.muted = true;
        probeVideo.autoplay = true;
        probeVideo.preload = 'metadata';
        probeVideo.addEventListener('timeupdate', () => {
            probeVideo.pause();
        }, { once: true });
        try {
            yield onMediaLoad(probeVideo);
        }
        catch (err) {
            // Failed to probe; treat as cancel.
            objectURLs.release(previewObjectUrl);
            objectURLs.release(videoObjectUrl);
            if (((_k = creatingVideoState()) === null || _k === void 0 ? void 0 : _k.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            if (isOperationCurrent(token)) {
                (_l = props.onAttach) === null || _l === void 0 ? void 0 : _l.call(props, undefined);
                persistingState = undefined;
            }
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(previewObjectUrl);
            objectURLs.release(videoObjectUrl);
            if (((_m = creatingVideoState()) === null || _m === void 0 ? void 0 : _m.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            return;
        }
        // A video is treated as a GIF only when gif uploads are allowed for this slot.
        const isAnimated = supportsMedia('gif') && canVideoBeAnimated({
            noSound: !resultPayload.hasSound,
            size: resultPayload.blob.size,
            isEditingMediaFromAlbum: false
        });
        let thumb;
        let thumbUrl;
        try {
            thumb = resultPayload.thumb || (yield createPosterFromVideo(probeVideo));
            thumbUrl = objectURLs.create(thumb.blob);
        }
        catch (err) {
            objectURLs.release(previewObjectUrl);
            objectURLs.release(videoObjectUrl);
            if (((_o = creatingVideoState()) === null || _o === void 0 ? void 0 : _o.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            if (isOperationCurrent(token)) {
                (_p = props.onAttach) === null || _p === void 0 ? void 0 : _p.call(props, undefined);
                persistingState = undefined;
            }
            (_q = editorResult.animatedPreview) === null || _q === void 0 ? void 0 : _q.remove();
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(previewObjectUrl);
            objectURLs.release(videoObjectUrl);
            objectURLs.release(thumbUrl);
            if (((_r = creatingVideoState()) === null || _r === void 0 ? void 0 : _r.editorResult) === editorResult) {
                setCreatingVideoState(undefined);
            }
            return;
        }
        const attachedVideo = {
            type: 'video',
            objectUrl: videoObjectUrl,
            blob: resultPayload.blob,
            width: editorResult.width,
            height: editorResult.height,
            duration: probeVideo.duration,
            isAnimated,
            hasSound: resultPayload.hasSound,
            thumb: {
                url: thumbUrl,
                blob: thumb.blob,
                size: thumb.size,
                isCover: !isAnimated && !!resultPayload.thumb
            }
        };
        objectURLs.release(previewObjectUrl);
        if (((_s = creatingVideoState()) === null || _s === void 0 ? void 0 : _s.editorResult) === editorResult) {
            setCreatingVideoState(undefined);
        }
        persistingState = nextPersistingState;
        (_t = props.onAttach) === null || _t === void 0 ? void 0 : _t.call(props, attachedVideo);
    });
    const handleUnchangedVideoFinish = (editorResult, token, nextPersistingState) => __awaiter(void 0, void 0, void 0, function* () {
        var _a, _b, _c, _d, _e, _f, _g, _h;
        let resultPayload;
        try {
            resultPayload = yield editorResult.getResult();
        }
        catch (err) {
            (_a = editorResult.animatedPreview) === null || _a === void 0 ? void 0 : _a.remove();
            return;
        }
        if (!isOperationCurrent(token)) {
            (_b = editorResult.animatedPreview) === null || _b === void 0 ? void 0 : _b.remove();
            return;
        }
        const videoObjectUrl = objectURLs.create(resultPayload.blob);
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            (_c = editorResult.animatedPreview) === null || _c === void 0 ? void 0 : _c.remove();
            return;
        }
        // Probe to get duration; dimensions come from the editor result.
        const probeVideo = createVideo({});
        probeVideo.src = videoObjectUrl;
        probeVideo.muted = true;
        probeVideo.preload = 'metadata';
        try {
            yield onMediaLoad(probeVideo);
        }
        catch (err) {
            objectURLs.release(videoObjectUrl);
            (_d = editorResult.animatedPreview) === null || _d === void 0 ? void 0 : _d.remove();
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            (_e = editorResult.animatedPreview) === null || _e === void 0 ? void 0 : _e.remove();
            return;
        }
        const isAnimated = supportsMedia('gif') && canVideoBeAnimated({
            noSound: !resultPayload.hasSound,
            size: resultPayload.blob.size,
            isEditingMediaFromAlbum: false
        });
        let thumb;
        let thumbUrl;
        try {
            thumb = resultPayload.thumb || (yield createPosterFromVideo(probeVideo));
            thumbUrl = objectURLs.create(thumb.blob);
        }
        catch (err) {
            objectURLs.release(videoObjectUrl);
            (_f = editorResult.animatedPreview) === null || _f === void 0 ? void 0 : _f.remove();
            return;
        }
        if (!isOperationCurrent(token)) {
            objectURLs.release(videoObjectUrl);
            objectURLs.release(thumbUrl);
            (_g = editorResult.animatedPreview) === null || _g === void 0 ? void 0 : _g.remove();
            return;
        }
        const attachedVideo = {
            type: 'video',
            objectUrl: videoObjectUrl,
            blob: resultPayload.blob,
            width: editorResult.width,
            height: editorResult.height,
            duration: probeVideo.duration,
            isAnimated,
            hasSound: resultPayload.hasSound,
            thumb: {
                url: thumbUrl,
                blob: thumb.blob,
                size: thumb.size,
                isCover: !isAnimated && !!resultPayload.thumb
            }
        };
        persistingState = nextPersistingState;
        (_h = props.onAttach) === null || _h === void 0 ? void 0 : _h.call(props, attachedVideo);
        if (!editorResult.animatedPreview)
            return;
        requestRAF(() => __awaiter(void 0, void 0, void 0, function* () {
            const target = videoEl();
            if (!target || !isOperationCurrent(token)) {
                editorResult.animatedPreview.remove();
                return;
            }
            const { promise, cancel } = animateImageToTarget({
                animatedImg: editorResult.animatedPreview,
                target
            });
            cancelAnimation = cancel;
            yield promise.catch(noop);
            editorResult.animatedPreview.remove();
        }));
    });
    const removeAttached = () => {
        var _a;
        invalidateOperation();
        (_a = props.onAttach) === null || _a === void 0 ? void 0 : _a.call(props, undefined);
        persistingState = undefined;
    };
    const mainMenuButtons = createMemo(() => {
        const result = [];
        if (supportsMedia('photo') || supportsMedia('video')) {
            result.push({
                icon: 'image',
                text: !supportsMedia('video') ? 'AttachPhoto' : !supportsMedia('photo') ? 'AttachVideo' : 'Chat.Input.Attach.PhotoOrVideo',
                onClick: onChoose
            });
        }
        if (supportsMedia('sticker')) {
            result.push({
                icon: 'stickers_face',
                text: 'AttachSticker',
                onClick: () => onChooseSticker(btn())
            });
        }
        if (supportsMedia('link')) {
            result.push({
                icon: 'link',
                text: 'Chat.Poll.AttachLink',
                onClick: onChooseLink
            });
        }
        return result;
    });
    const setMainMenuOpen = useMenu({
        pivot: btn,
        buttons: mainMenuButtons
    });
    const setIsPhotoMenuOpen = useMenu({
        pivot: img,
        buttons: () => [
            {
                icon: 'brush',
                text: 'EditThisPhoto',
                onClick: onEdit
            },
            {
                icon: 'replace',
                text: 'ReplacePhoto',
                onClick: onChoose
            },
            {
                icon: 'delete',
                text: 'Remove',
                onClick: removeAttached
            }
        ]
    });
    const setIsVideoMenuOpen = useMenu({
        pivot: videoEl,
        buttons: () => [
            ...(persistingState ? [{
                    icon: 'brush',
                    get text() {
                        return isAttachedGIF() ? 'EditThisGIF' : 'EditThisVideo';
                    },
                    onClick: onEdit
                }] : []),
            {
                icon: 'replace',
                get text() {
                    return isAttachedGIF() ? 'ReplaceGIF' : 'ReplaceVideo';
                },
                onClick: onChoose
            },
            {
                icon: 'delete',
                text: 'Remove',
                onClick: removeAttached
            }
        ]
    });
    const setIsStickerMenuOpen = useMenu({
        pivot: stickerEl,
        buttons: () => [
            {
                icon: 'replace',
                text: 'ReplaceSticker',
                onClick: () => onChooseSticker(stickerEl())
            },
            {
                icon: 'delete',
                text: 'Remove',
                onClick: removeAttached
            }
        ]
    });
    const setIsLinkMenuOpen = useMenu({
        pivot: linkEl,
        buttons: () => [
            {
                icon: 'edit',
                text: 'Edit',
                onClick: onChooseLink
            },
            {
                icon: 'delete',
                text: 'Remove',
                onClick: removeAttached
            }
        ]
    });
    const onMainButtonClick = (e) => {
        if (mainMenuButtons().length === 0)
            return;
        if (mainMenuButtons().length === 1) {
            mainMenuButtons()[0].onClick(e);
            return;
        }
        setMainMenuOpen(true);
    };
    const onCancelCreation = (e) => {
        var _a, _b;
        e.stopPropagation();
        const state = creatingVideoState();
        (_b = state === null || state === void 0 ? void 0 : (_a = state.editorResult).cancel) === null || _b === void 0 ? void 0 : _b.call(_a);
    };
    // Note: on img and video elements or their parents, keep on:click, as it is not canceled when this is rendered inside message bubbles
    return (<Switch>
      <Match when={creatingVideoState()} keyed>
        {(state) => (<div class={`${props.imgClass} ${styles.videoCreatingWrapper}`} on:click={onCancelCreation}>
            <img ref={setVideoPreviewImg} src={state.previewObjectUrl} alt='' class={styles.videoCreatingPreview}/>
            <div class={styles.videoCreatingOverlay}>
              <div class={styles.videoCreatingProgress}>
                <ProgressCircleSVG progress={state.progress()} strokeThickness={1 / 8} stroke='white'/>
              </div>
              <div role='button' class={styles.videoCreatingCancel}>
                <IconTsx icon='close' class={styles.videoCreatingCancelIcon}/>
              </div>
            </div>
          </div>)}
      </Match>
      <Match when={((_a = props.attachedMedia) === null || _a === void 0 ? void 0 : _a.type) === 'photo' && props.attachedMedia} keyed>
        {(attachedMedia) => (<img ref={setImg} class={props.imgClass} src={attachedMedia.objectUrl} alt='' on:click={() => setIsPhotoMenuOpen(true)}/>)}
      </Match>
      <Match when={((_b = props.attachedMedia) === null || _b === void 0 ? void 0 : _b.type) === 'video' && props.attachedMedia} keyed>
        {(attachedMedia) => (<div class={`${props.imgClass} ${styles.videoAttachmentWrapper}`} on:click={() => setIsVideoMenuOpen(true)}>
            <video ref={setVideoEl} class={styles.videoAttachmentVideo} src={attachedMedia.objectUrl} muted playsinline/>
            <div class={styles.videoAttachmentDim}/>
            <div class={styles.videoAttachmentBadge}>
              {attachedMedia.isAnimated ?
                'GIF' :
                <IconTsx icon='play' class={styles.videoAttachmentBadgeIcon}/>}
            </div>
          </div>)}
      </Match>
      <Match when={((_c = props.attachedMedia) === null || _c === void 0 ? void 0 : _c.type) === 'sticker' && props.attachedMedia} keyed>
        {(sticker) => (<StickerPreview docId={sticker.docId} class={props.imgClass} ref={setStickerEl} onClick={() => setIsStickerMenuOpen(true)}/>)}
      </Match>
      <Match when={((_d = props.attachedMedia) === null || _d === void 0 ? void 0 : _d.type) === 'link' && props.attachedMedia} keyed>
        {(link) => {
            const photo = () => {
                var _a, _b;
                const webpage = (_a = link.preview) === null || _a === void 0 ? void 0 : _a.webpage;
                return (webpage === null || webpage === void 0 ? void 0 : webpage._) === 'webPage' && ((_b = webpage.photo) === null || _b === void 0 ? void 0 : _b._) === 'photo' ? unwrap(webpage.photo) : undefined;
            };
            return (<button type='button' aria-label={I18n.i18n('Chat.Poll.AttachLink').textContent} ref={setLinkEl} class={classNames(props.imgClass, styles.linkAttachment)} classList={{ [styles.withPhoto]: !!photo() }} on:click={() => setIsLinkMenuOpen(true)}>
              <Switch>
                <Match when={photo()} keyed>
                  {(photo) => (<PhotoTsx class={classNames(styles.linkAttachmentPhoto, 'media-container-cover')} photo={photo} boxWidth={40} boxHeight={40} withoutPreloader/>)}
                </Match>
              </Switch>
              <div class={styles.linkAttachmentDim}/>
              <IconTsx icon='link' class={styles.linkAttachmentIcon}/>
            </button>);
        }}
      </Match>
      <Match when>
        <ButtonIconTsx ref={setBtn} class={props.btnClass} icon='attach' onClick={onMainButtonClick}/>
      </Match>
    </Switch>);
};
function useMenu(args) {
    const { ButtonMenuSync } = useHotReloadGuard();
    const [isMenuOpen, setIsMenuOpen] = createSignal(false);
    createEffect(on(isMenuOpen, (open) => {
        if (!open)
            return;
        const isCleaned = useIsCleaned();
        const buttonMenu = ButtonMenuSync({ buttons: args.buttons() });
        buttonMenu.style.position = 'fixed';
        buttonMenu.style.top = 'unset';
        getOverlayRoot().appendChild(buttonMenu);
        requestRAF(() => {
            if (isCleaned())
                return;
            positionFloatingMenu(args.pivot().getBoundingClientRect(), buttonMenu, 'right-center', [12, 0]);
            contextMenuController.openBtnMenu(buttonMenu, () => __awaiter(this, void 0, void 0, function* () {
                yield pause(400);
                setIsMenuOpen(false);
            }));
        });
        onCleanup(() => {
            buttonMenu.remove();
        });
    }));
    return setIsMenuOpen;
}
