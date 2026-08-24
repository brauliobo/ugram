var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import createVideo from '@helpers/dom/createVideo';
import renderImageFromUrl from '@helpers/dom/renderImageFromUrl';
import appDownloadManager from '@lib/appDownloadManager';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import animationIntersector from '@components/animationIntersector';
import wrapSticker from '@components/wrappers/sticker';
import { EMOJI_TEXT_COLOR } from '@components/emoticonsDropdown';
import { getStickerSetInputById } from '@lib/appManagers/utils/stickers/getStickerSetInput';
import { createObjectURL, revokeObjectURL } from '@helpers/objectUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
export default function wrapStickerSetThumb(_a) {
    return __awaiter(this, arguments, void 0, function* ({ set, lazyLoadQueue, container, group, autoplay, width, height, managers = rootScope.managers, middleware, textColor }) {
        var _b, _c;
        if ((_b = set.thumbs) === null || _b === void 0 ? void 0 : _b.length) {
            container.classList.add('media-sticker-wrapper');
            lazyLoadQueue.push({
                div: container,
                load: () => __awaiter(this, void 0, void 0, function* () {
                    var _a;
                    const downloadOptions = yield managers.appStickersManager.getStickerSetThumbDownloadOptions(set);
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
                })
            });
            return;
        }
        let getDocPromise;
        if (set.thumb_document_id) {
            getDocPromise = managers.appEmojiManager.getCustomEmojiDocument(set.thumb_document_id);
        }
        else {
            getDocPromise = managers.appStickersManager.getStickerSet(getStickerSetInputById(set)).then((stickerSet) => stickerSet.documents[0]);
        }
        const doc = yield getDocPromise;
        if (!doc) {
            return;
        }
        const attribute = doc.attributes.find((a) => a._ === 'documentAttributeCustomEmoji');
        // as thumb will be used first sticker
        wrapSticker({
            doc,
            div: container,
            group: group,
            lazyLoadQueue,
            managers,
            width,
            height,
            middleware,
            textColor: ((_c = attribute === null || attribute === void 0 ? void 0 : attribute.pFlags) === null || _c === void 0 ? void 0 : _c.text_color) ? textColor || EMOJI_TEXT_COLOR : undefined
        }); // kostil
    });
}
