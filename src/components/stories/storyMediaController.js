var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import rootScope from '@lib/rootScope';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import {IS_SAFARI} from '@environment/userAgent';
import {getMiddleware} from '@helpers/middleware';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';

let processing = false;
const wrappedStories = new Map();

function pollStories() {
    if(processing) return;
    processing = true;
    const promises = [];
    wrappedStories.forEach((map, peerId) => {
        const ids = [...map.keys()];
        promises.push(rootScope.managers.appStoriesManager.getStoriesById(peerId, ids, true).then(() => {
            ids.forEach(id => {
                if(!map.get(id).mounted) {
                    map.delete(id);
                    if(!map.size) wrappedStories.delete(peerId);
                }
            });
        }));
    });
    Promise.all(promises).finally(() => {
        processing = false;
    });
}

setInterval(pollStories, 300e3);
window.wrappedStories = wrappedStories;

function applyContainerProps(container, props = {}) {
    Object.entries(props).forEach(([key, value]) => {
        if(key === 'class') container.className = value;
        else if(key.startsWith('on') && typeof value === 'function') container.addEventListener(key.slice(2).toLowerCase(), value);
        else container.setAttribute(key, value);
    });
}

export function createStoryMediaController(props) {
    const helper = props.middleware?.create ? props.middleware.create() : getMiddleware();
    const middleware = helper.get();
    const container = document.createElement('div');
    const thumbState = createObservableSnapshot();
    const mediaState = createObservableSnapshot();
    const readyState = createObservableSnapshot(false);
    let resolveReady;
    const readyPromise = new Promise(resolve => {
        resolveReady = resolve;
    });
    let disposed = false;
    applyContainerProps(container, props.containerProps);

    let map = wrappedStories.get(props.peerId);
    if(!map) wrappedStories.set(props.peerId, map = new Map());
    let cache = map.get(props.storyItem.id);
    if(!cache) map.set(props.storyItem.id, cache = {mounted: 0});
    cache.mounted++;

    const setReady = () => {
        if(readyState.setSnapshot(true)) resolveReady(container);
    };
    const setChildrenClassName = (wrapped, className) => {
        [wrapped.images.thumb, wrapped.images.full].filter(Boolean).forEach(image => image.classList.add(className));
    };
    const messageMedia = props.storyItem.media;
    let mediaResult;
    if(messageMedia._ === 'messageMediaPhoto') {
        const photo = messageMedia.document || messageMedia.photo;
        mediaResult = wrapPhoto(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, props), {
            container,
            photo,
            middleware
        }), props.forPreview && Object.assign(Object.assign({}, props.noAspecter && {
            size: choosePhotoSize(photo, 150, 200)
        }), {useRenderCache: false})), props.forViewer && {
            size: choosePhotoSize(photo, Infinity, Infinity),
            noFadeIn: true
        }), {withoutPreloader: !props.withPreloader}));
        mediaResult.then(result => __awaiter(void 0, void 0, void 0, function* () {
            if(!middleware()) return;
            if(props.childrenClassName) setChildrenClassName(result, props.childrenClassName);
            yield result.loadPromises.thumb;
            if(!middleware()) return;
            thumbState.setSnapshot(result.images.thumb);
            setReady();
            yield result.loadPromises.full;
            if(middleware()) mediaState.setSnapshot(result.images.full);
        }));
    }
    else if(messageMedia._ === 'messageMediaDocument') {
        const document = messageMedia.document;
        const altDocument = messageMedia.alt_documents?.[0];
        mediaResult = wrapVideo(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, props), {
            container,
            doc: document,
            altDoc: altDocument,
            middleware
        }), props.forViewer && {
            noInfo: true,
            noAutoplayAttribute: true
        }), props.forPreview && Object.assign(Object.assign({}, props.noAspecter && {
            photoSize: choosePhotoSize(document, 200, 200, false)
        }), {onlyPreview: true})), {withoutPreloader: !props.withPreloader}));
        mediaResult.then(result => __awaiter(void 0, void 0, void 0, function* () {
            if(!middleware()) return;
            if(props.childrenClassName) {
                if(result?.thumb) setChildrenClassName(result.thumb, props.childrenClassName);
                if(result?.video) result.video.classList.add(props.childrenClassName);
            }
            if(result?.thumb) yield result.thumb.loadPromises.thumb;
            if(!middleware()) return;
            if(result?.thumb) thumbState.setSnapshot(result.thumb.images.full || result.thumb.images.thumb);
            setReady();
            const video = result?.video;
            if(video && props.forViewer) {
                video.loop = false;
                video.muted = true;
                if(IS_SAFARI) video.load();
            }
            yield result?.loadPromise;
            if(middleware()) mediaState.setSnapshot(video);
        }));
    }

    const dispose = () => {
        if(disposed) return;
        disposed = true;
        cache.mounted--;
        helper.destroy();
    };
    props.middleware?.onDestroy(dispose);
    return {
        container,
        div: container,
        dispose,
        media: createSnapshotAccessor(mediaState),
        mediaResult,
        ready: createSnapshotAccessor(readyState),
        readyPromise,
        thumb: createSnapshotAccessor(thumbState)
    };
}
