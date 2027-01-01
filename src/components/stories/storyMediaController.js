
import rootScope from '@lib/rootScope';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
import {IS_SAFARI} from '@environment/userAgent';
import {getMiddleware} from '@helpers/middleware';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import backend from '@backend';
import {MediaKind} from '@backend/model';

let processing = false;
const wrappedStories = new Map();

function pollStories() {
    if(processing) return;
    processing = true;
    const promises = [];
    wrappedStories.forEach((map, peerId) => {
        const ids = [...map.keys()];
        promises.push(backend.stories.getByIds({peerId, storyIds: ids, force: true}).then(() => {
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
    let rejectReady;
    let settled = false;
    const readyPromise = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    let disposed = false;
    applyContainerProps(container, props.containerProps);

    let map = wrappedStories.get(props.peerId);
    if(!map) wrappedStories.set(props.peerId, map = new Map());
    let cache = map.get(props.storyItem.id);
    if(!cache) map.set(props.storyItem.id, cache = {mounted: 0});
    cache.mounted++;

    const setReady = () => {
        if(settled) {
            return;
        }
        settled = true;
        readyState.setSnapshot(true);
        resolveReady(container);
    };
    const setFailed = (err) => {
        if(settled) {
            return;
        }
        settled = true;
        rejectReady(err instanceof Error ? err : new Error(String(err || 'STORY_MEDIA_FAILED')));
    };
    const setChildrenClassName = (wrapped, className) => {
        [wrapped.images.thumb, wrapped.images.full].filter(Boolean).forEach((image) => image.classList.add(className));
    };
    const messageMedia = props.storyItem?.media;
    const mediaKind = backend.model.media.kind(messageMedia);
    let mediaResult;
    let videoElement;
    if(mediaKind === MediaKind.PHOTO) {
        const photo = messageMedia.document || messageMedia.photo;
        if(!photo) {
            setFailed(new Error('STORY_MEDIA_MISSING_PHOTO'));
        } else {
            mediaResult = wrapPhoto(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, props), {
                container,
                photo,
                middleware
            }), props.forPreview && Object.assign(Object.assign({}, props.noAspecter && {
                size: backend.model.media.choosePhotoSize(photo, 150, 200)
            }), {useRenderCache: false})), props.forViewer && {
                size: backend.model.media.choosePhotoSize(photo, Infinity, Infinity),
                boxWidth: 420,
                boxHeight: 746,
                noFadeIn: true
            }), {withoutPreloader: !props.withPreloader}));
            Promise.resolve(mediaResult).then(async(result) => {
                if(!middleware()) return;
                if(props.childrenClassName && result) setChildrenClassName(result, props.childrenClassName);
                if(result?.loadPromises?.thumb) {
                    await result.loadPromises.thumb.catch(() => {});
                }
                if(!middleware()) return;
                if(result?.images?.thumb) thumbState.setSnapshot(result.images.thumb);
                setReady();
                if(result?.loadPromises?.full) {
                    await result.loadPromises.full.catch(() => {});
                }
                if(middleware() && result?.images?.full) {
                    mediaState.setSnapshot(result.images.full);
                }
            }).catch((err) => {
                if(middleware()) setFailed(err);
            });
        }
    }
    else if(mediaKind === MediaKind.DOCUMENT) {
        const document = messageMedia.document;
        const altDocument = backend.model.media.alternativeDocuments(messageMedia)[0];
        if(!document) {
            setFailed(new Error('STORY_MEDIA_MISSING_DOCUMENT'));
        } else {
            mediaResult = wrapVideo(Object.assign(Object.assign(Object.assign(Object.assign(Object.assign({}, props), {
                container,
                doc: document,
                altDoc: altDocument,
                middleware
            }), props.forViewer && {
                boxWidth: 420,
                boxHeight: 746,
                noInfo: true,
                noAutoplayAttribute: true
            }), props.forPreview && Object.assign(Object.assign({}, props.noAspecter && {
                photoSize: backend.model.media.choosePhotoSize(document, 200, 200, false)
            }), {onlyPreview: true})), {withoutPreloader: !props.withPreloader}));
            Promise.resolve(mediaResult).then(async(result) => {
                if(!middleware()) return;
                if(props.childrenClassName) {
                    if(result?.thumb) setChildrenClassName(result.thumb, props.childrenClassName);
                    if(result?.video) result.video.classList.add(props.childrenClassName);
                }
                if(result?.thumb?.loadPromises?.thumb) {
                    await result.thumb.loadPromises.thumb.catch(() => {});
                }
                if(!middleware()) return;
                if(result?.thumb) thumbState.setSnapshot(result.thumb.images.full || result.thumb.images.thumb);
                const video = videoElement = result?.video;
                if(video && props.forViewer) {
                    video.loop = true;
                    video.muted = props.muted !== false;
                    video.playsInline = true;
                    if(IS_SAFARI) video.load();
                    const playPromise = video.play?.();
                    if(playPromise && typeof playPromise.catch === 'function') {
                        playPromise.catch(() => {});
                    }
                }
                setReady();
                if(result?.loadPromise) {
                    await result.loadPromise.catch(() => {});
                }
                if(middleware() && video) {
                    mediaState.setSnapshot(video);
                    if(props.forViewer && video.paused && !props.paused) {
                        const playPromise = video.play?.();
                        if(playPromise && typeof playPromise.catch === 'function') {
                            playPromise.catch(() => {});
                        }
                    }
                }
            }).catch((err) => {
                if(middleware()) setFailed(err);
            });
        }
    }
    else {
        setFailed(new Error(`STORY_MEDIA_UNSUPPORTED:${mediaKind || 'empty'}`));
    }

    const setMuted = (muted) => {
        if(videoElement) {
            videoElement.muted = Boolean(muted);
        }
    };
    const setPaused = (paused) => {
        if(!videoElement) {
            return;
        }
        if(paused) {
            videoElement.pause?.();
        } else {
            const p = videoElement.play?.();
            if(p && typeof p.catch === 'function') {
                p.catch(() => {});
            }
        }
    };

    const dispose = () => {
        if(disposed) return;
        disposed = true;
        if(videoElement) {
            try {
                videoElement.pause?.();
            } catch(_err) {}
            videoElement = undefined;
        }
        cache.mounted--;
        helper.destroy();
    };
    props.middleware?.onDestroy(dispose);
    return {
        container,
        div: container,
        dispose,
        getVideo: () => videoElement,
        isVideo: mediaKind === MediaKind.DOCUMENT,
        media: createSnapshotAccessor(mediaState),
        mediaResult,
        ready: createSnapshotAccessor(readyState),
        readyPromise,
        setMuted,
        setPaused,
        thumb: createSnapshotAccessor(thumbState)
    };
}
