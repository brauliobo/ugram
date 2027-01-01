import createVideo from '@helpers/dom/createVideo';
import renderImageFromUrl from '@helpers/dom/renderImageFromUrl';
import appDownloadManager from '@lib/appDownloadManager';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import animationIntersector from '@components/animationIntersector';
import wrapSticker from '@components/wrappers/sticker';
import { EMOJI_TEXT_COLOR } from '@components/emoticonsDropdown';
import { createObjectURL, revokeObjectURL } from '@helpers/objectUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import backend from '@backend';
import { StickerSetRefKind } from '@backend/model';
export default async function wrapStickerSetThumb({ set, lazyLoadQueue, container, group, autoplay, width, height, middleware, textColor }) {
        var _b, _c;
        if ((_b = set.thumbs) === null || _b === void 0 ? void 0 : _b.length) {
            container.classList.add('media-sticker-wrapper');
            lazyLoadQueue.push({
                div: container,
                load: async() => {
                    var _a;
                    const downloadOptions = await backend.stickers.getStickerSetThumbDownloadOptions(set);
                    const promise = appDownloadManager.download(downloadOptions);
                    const isLottie = downloadOptions.mimeType === 'application/x-tgsticker';
                    if (isLottie) {
                        return promise.then((blob) => {
                            lottieLoader.loadAnimationWorker({
                                container,
                                loop: true,
                                autoplay,
                                animationData: blob,
                                width,
                                height,
                                needUpscale: true,
                                name: 'setThumb' + set.id,
                                group,
                                middleware
                            });
                        });
                    }
                    else {
                        const isVideo = (_a = set.thumbs) === null || _a === void 0 ? void 0 : _a.some((thumb) => thumb.type === 'v');
                        let media;
                        if (isVideo) {
                            media = createVideo({ middleware });
                            media.autoplay = true;
                            media.muted = true;
                            media.loop = true;
                        }
                        else {
                            media = new Image();
                        }
                        media.classList.add('media-sticker');
                        return promise.then((blob) => {
                            if (!middleware()) {
                                return;
                            }
                            const url = createObjectURL(blob);
                            middleware.onClean(() => {
                                clearMediaElementSource(media);
                                revokeObjectURL(url);
                            });
                            renderImageFromUrl(media, url, () => {
                                if (!middleware()) {
                                    return;
                                }
                                container.append(media);
                                if (isVideo) {
                                    animationIntersector.addAnimation({
                                        animation: media,
                                        controlled: middleware,
                                        group,
                                        observeElement: media,
                                        type: 'video'
                                    });
                                }
                            });
                        });
                    }
                }
            });
            return;
        }
        let getDocPromise;
        const {thumbDocumentId} = backend.model.media.stickerSetDetails(set);
    if (thumbDocumentId) {
            getDocPromise = backend.stickers.getCustomEmojiDocument(thumbDocumentId);
        }
        else {
            getDocPromise = backend.stickers.getStickerSet(backend.model.input.stickerSetRef({ kind: StickerSetRefKind.ID, stickerSet: set })).then((stickerSet) => stickerSet.documents[0]);
        }
        const doc = await getDocPromise;
        if (!doc) {
            return;
        }
        // as thumb will be used first sticker
        wrapSticker({
            doc,
            div: container,
            group: group,
            lazyLoadQueue,
            width,
            height,
            middleware,
            textColor: backend.model.media.isCustomEmojiTextColor(doc) ? textColor || EMOJI_TEXT_COLOR : undefined
        }); // kostil
    }
