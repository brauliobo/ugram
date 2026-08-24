var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, createEffect, on, onCleanup } from 'solid-js';
import { unwrap } from 'solid-js/store';
import rootScope from '@lib/rootScope';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import deferredPromise from '@helpers/cancellablePromise';
import { IS_SAFARI } from '@environment/userAgent';
import createMiddleware from '@helpers/solid/createMiddleware';
let processing = false;
const pollStories = () => {
    if (processing)
        return;
    const promises = [];
    wrappedStories.forEach((map, peerId) => {
        const ids = [...map.keys()];
        const promise = rootScope.managers.appStoriesManager.getStoriesById(peerId, ids, true).then(() => {
            ids.forEach((id) => {
                if (!map.get(id).mounted) {
                    map.delete(id);
                    if (!map.size) {
                        wrappedStories.delete(peerId);
                    }
                }
            });
        });
        promises.push(promise);
    });
    Promise.all(promises).then(() => {
        processing = false;
    });
};
const wrappedStories = new Map();
window.wrappedStories = wrappedStories;
setInterval(pollStories, 300e3);
export const wrapStoryMedia = (props) => {
    const [thumb, setThumb] = createSignal();
    const [media, setMedia] = createSignal();
    const [ready, setReady] = createSignal(false);
    let map = wrappedStories.get(props.peerId);
    if (!map) {
        wrappedStories.set(props.peerId, map = new Map());
    }
    let c = map.get(props.storyItem.id);
    if (!c) {
        map.set(props.storyItem.id, c = { mounted: 0 });
    }
    ++c.mounted;
    onCleanup(() => {
        --c.mounted;
    });
    const messageMedia = unwrap(props.storyItem.media);
    const middleware = createMiddleware().get();
    let div;
    const container = <div ref={div} {...(props.containerProps || {})}></div>;
    const setChildrenClassName = (wrapped, className) => {
        [
            wrapped.images.thumb,
            wrapped.images.full
        ].filter(Boolean).forEach((image) => {
            image.classList.add(className);
        });
    };
    const wrappers = {
        photo: (messageMedia) => {
            const photo = messageMedia.document || messageMedia.photo;
            const result = wrapPhoto(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, props), { container: div, photo,
                middleware }), (props.forPreview && Object.assign(Object.assign({}, (props.noAspecter && {
                size: choosePhotoSize(photo, 150, 200)
            })), { 
                // size: choosePhotoSize(photo, 150, 200),
                useRenderCache: false }))), (props.forViewer && {
                size: choosePhotoSize(photo, Infinity, Infinity),
                // noBlur: true,
                noFadeIn: true
                // noThumb: true
            })), { withoutPreloader: !props.withPreloader }));
            result.then((result) => __awaiter(void 0, void 0, void 0, function* () {
                if (!middleware())
                    return;
                if (props.childrenClassName)
                    setChildrenClassName(result, props.childrenClassName);
                yield result.loadPromises.thumb;
                if (!middleware())
                    return;
                setThumb(result.images.thumb);
                setReady(true);
                yield result.loadPromises.full;
                if (!middleware())
                    return;
                setMedia(result.images.full);
            }));
            return result;
        },
        video: (messageMedia) => {
            var _a;
            const document = messageMedia.document;
            const altDocument = (_a = messageMedia.alt_documents) === null || _a === void 0 ? void 0 : _a[0]; // Supposedly there is only one alt document for stories
            const result = wrapVideo(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, props), { container: div, doc: document, altDoc: altDocument, 
                // ignoreStreaming: true,
                middleware }), (props.forViewer && {
                // noPreview: true,
                noInfo: true,
                // noPlayButton: true,
                noAutoplayAttribute: true
            })), (props.forPreview && Object.assign(Object.assign({}, (props.noAspecter && {
                photoSize: choosePhotoSize(document, 200, 200, false)
            })), { onlyPreview: true }))), { withoutPreloader: !props.withPreloader }));
            result.then((result) => __awaiter(void 0, void 0, void 0, function* () {
                if (!middleware())
                    return;
                if (props.childrenClassName) {
                    if (result === null || result === void 0 ? void 0 : result.thumb)
                        setChildrenClassName(result.thumb, props.childrenClassName);
                    if (result === null || result === void 0 ? void 0 : result.video)
                        result.video.classList.add(props.childrenClassName);
                }
                if (result === null || result === void 0 ? void 0 : result.thumb)
                    yield result.thumb.loadPromises.thumb;
                if (!middleware())
                    return;
                if (result === null || result === void 0 ? void 0 : result.thumb)
                    setThumb(result.thumb.images.full || result.thumb.images.thumb);
                setReady(true);
                const video = result === null || result === void 0 ? void 0 : result.video;
                if (video && props.forViewer) {
                    video.loop = false;
                    video.muted = true;
                    if (IS_SAFARI) { // * force Safari to load the video
                        video.load();
                    }
                }
                yield (result === null || result === void 0 ? void 0 : result.loadPromise);
                if (!middleware())
                    return;
                setMedia(video);
            }));
            return result;
        }
    };
    let mediaResult;
    switch (messageMedia._) {
        case 'messageMediaPhoto': {
            mediaResult = wrappers.photo(messageMedia);
            break;
        }
        case 'messageMediaDocument': {
            // if(!props.group && props.forPreview) {
            //   mediaResult = wrappers.photo(messageMedia);
            // } else {
            mediaResult = wrappers.video(messageMedia);
            // }
            break;
        }
    }
    return { container, div, media, mediaResult, thumb, ready };
};
export const StoryPreview = (props) => {
    let { loadPromises } = props;
    if (loadPromises) {
        delete props.loadPromises;
    }
    const loadPromise = loadPromises && deferredPromise();
    loadPromises === null || loadPromises === void 0 ? void 0 : loadPromises.push(loadPromise);
    loadPromises = undefined;
    const [storyItem, setStoryItem] = createSignal(undefined, { equals: false });
    const [f, setF] = createSignal();
    rootScope.managers.acknowledged.appStoriesManager.getStoryById(props.peerId, props.storyId)
        .then((result) => __awaiter(void 0, void 0, void 0, function* () {
        if (!result.cached) {
            loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.resolve();
        }
        const storyItem = yield result.result;
        setStoryItem(storyItem);
    }));
    const onStoryItem = (storyItem) => {
        var _a;
        if (!storyItem) {
            (_a = props.onExpiredStory) === null || _a === void 0 ? void 0 : _a.call(props);
            loadPromise.resolve();
            return;
        }
        onCleanup(() => {
            loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.reject();
        });
        // catchError(() => {
        //   wrapStoryMedia({
        //     ...props,
        //     storyItem,
        //     forPreview: true
        //   });
        // }, (err) => {
        //   console.error('error', err);
        // });
        const { container, ready } = wrapStoryMedia(Object.assign(Object.assign({}, props), { storyItem, forPreview: true }));
        createEffect(on(() => ready(), () => {
            loadPromise === null || loadPromise === void 0 ? void 0 : loadPromise.resolve();
            setF(container);
        }, { defer: true }));
    };
    createEffect(on(() => storyItem(), onStoryItem, { defer: true }));
    return (<>{f}</>);
};
