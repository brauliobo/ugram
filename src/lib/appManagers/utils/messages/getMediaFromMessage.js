import toArray from '@helpers/array/toArray';
import generatePhotoForExtendedMediaPreview from '@appManagers/utils/photos/generatePhotoForExtendedMediaPreview';
export default function getMediaFromMessage(message, onlyInner = false, index) {
    if (!message)
        return;
    let media;
    if (message.action) {
        media = message.action.photo;
    }
    else if (message.media) {
        let messageMedia = message.media;
        const extendedMedia = messageMedia.extended_media;
        if (messageMedia.webpage) {
            messageMedia = messageMedia.webpage;
        }
        else if (extendedMedia) {
            const media = toArray(extendedMedia)[index !== null && index !== void 0 ? index : 0];
            messageMedia = media.media;
            if (!messageMedia) {
                return generatePhotoForExtendedMediaPreview(media);
            }
        }
        media = /* (messageMedia as MessageMedia.messageMediaDocument).alt_document || */
            messageMedia.document ||
                messageMedia.photo ||
                (onlyInner ? undefined : messageMedia.game || messageMedia);
    }
    return media;
}
