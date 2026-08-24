var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import mediaSizes from '@helpers/mediaSizes';
import getMediaFromMessage from '@appManagers/utils/messages/getMediaFromMessage';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import rootScope from '@lib/rootScope';
import prepareAlbum from '@components/prepareAlbum';
import wrapMediaSpoiler from '@components/wrappers/mediaSpoiler';
import wrapPhoto from '@components/wrappers/photo';
import wrapVideo from '@components/wrappers/video';
export default function wrapAlbum({ messages, media, attachmentDiv, middleware, uploading, lazyLoadQueue, isOut, chat, loadPromises, autoDownload, managers = rootScope.managers, animationGroup, spoilered, videoTimes, uploadingFileName, sensitive }) {
    const items = [];
    // !lowest msgID will be the FIRST in album
    for (const message of media || messages) {
        const isMessage = !!messages;
        const media = isMessage ? getMediaFromMessage(message, true) : message;
        const size = media._ === 'photo' ?
            choosePhotoSize(media, 480, 480) :
            { w: media.w, h: media.h };
        items.push({ size, media: media, message: isMessage ? message : undefined });
    }
    /* // * pending
    if(storage[0] < 0) {
      items.reverse();
    } */
    prepareAlbum({
        container: attachmentDiv,
        items: items.map((i) => ({ w: i.size.w, h: i.size.h })),
        maxWidth: mediaSizes.active.album.width,
        minWidth: 100,
        spacing: 1,
        forMedia: true,
        noGroupedItem: !messages
    });
    const { width, height } = attachmentDiv.style;
    const containerWidth = parseInt(width);
    const containerHeight = parseInt(height);
    items.forEach((item, idx) => {
        var _a;
        const { size, media, message } = item;
        const messageMedia = message === null || message === void 0 ? void 0 : message.media;
        const hasSpoiler = spoilered || sensitive || !!((_a = messageMedia === null || messageMedia === void 0 ? void 0 : messageMedia.pFlags) === null || _a === void 0 ? void 0 : _a.spoiler);
        const div = attachmentDiv.children[idx];
        if (message) {
            div.dataset.mid = '' + message.mid;
            div.dataset.peerId = '' + message.peerId;
        }
        else {
            div.dataset.index = '' + idx;
        }
        const mediaDiv = div.firstElementChild;
        const isPhoto = media._ === 'photo';
        let thumbPromise;
        if (isPhoto) {
            thumbPromise = wrapPhoto({
                photo: media,
                message,
                container: mediaDiv,
                boxWidth: 0,
                boxHeight: 0,
                isOut,
                lazyLoadQueue,
                middleware,
                size,
                loadPromises,
                autoDownloadSize: autoDownload.photo,
                managers,
                uploadingFileName: uploadingFileName === null || uploadingFileName === void 0 ? void 0 : uploadingFileName[idx]
            });
        }
        else {
            thumbPromise = wrapVideo({
                doc: media,
                container: mediaDiv,
                message,
                boxWidth: 0,
                boxHeight: 0,
                withTail: false,
                isOut,
                lazyLoadQueue,
                middleware,
                loadPromises,
                autoDownload,
                managers,
                noAutoplayAttribute: true,
                uploadingFileName: uploadingFileName === null || uploadingFileName === void 0 ? void 0 : uploadingFileName[idx]
            });
        }
        if (thumbPromise) {
            loadPromises === null || loadPromises === void 0 ? void 0 : loadPromises.push(thumbPromise);
        }
        if (hasSpoiler) {
            const promise = (thumbPromise || Promise.resolve()).then(() => __awaiter(this, void 0, void 0, function* () {
                if (!middleware()) {
                    return;
                }
                const { width, height } = div.style;
                const itemWidth = +width.slice(0, -1) / 100 * containerWidth;
                const itemHeight = +height.slice(0, -1) / 100 * containerHeight;
                const container = yield wrapMediaSpoiler({
                    media,
                    animationGroup,
                    middleware,
                    width: itemWidth,
                    height: itemHeight,
                    sensitive
                });
                if (!middleware()) {
                    return;
                }
                mediaDiv.append(container);
            }));
            loadPromises === null || loadPromises === void 0 ? void 0 : loadPromises.push(promise);
        }
        const videoTime = videoTimes === null || videoTimes === void 0 ? void 0 : videoTimes[idx];
        if (videoTime) {
            mediaDiv.append(videoTime);
        }
    });
}
