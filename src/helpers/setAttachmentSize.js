import { REPLIES_HIDDEN_CHANNEL_ID } from '@appManagers/constants';
import choosePhotoSize from '@appManagers/utils/photos/choosePhotoSize';
import { makeMediaSize } from '@helpers/mediaSize';
import { MEDIA_SIZE_LIMITS } from '@helpers/mediaSizes';
import isWebDocument from '@appManagers/utils/webDocs/isWebDocument';
export const EXPAND_TEXT_WIDTH = 320;
export const MIN_IMAGE_WIDTH = MEDIA_SIZE_LIMITS.mediaMinSize;
export const MIN_SIDE_SIZE = MEDIA_SIZE_LIMITS.mediaMinSize;
export const MIN_VIDEO_SIDE_SIZE = 368;
export function getStoryAttachmentSize(storySize, withReplies = false) {
    if (!withReplies) {
        return storySize;
    }
    return makeMediaSize(
        Math.min(storySize.height, Math.max(storySize.width, EXPAND_TEXT_WIDTH)),
        storySize.height
    );
}
export function setStoryAttachmentSize(element, storySize, withReplies = false) {
    const attachmentSize = getStoryAttachmentSize(storySize, withReplies);
    return setAttachmentSize({
        element,
        size: attachmentSize,
        boxWidth: attachmentSize.width,
        boxHeight: attachmentSize.height,
        noMinSize: true
    });
}
export function setAttachmentParentMaxWidth(parent, attachment) {
    const width = attachment.style.width;
    if (width) {
        parent.style.maxWidth = `min(100%, ${width})`;
    }
}
export default function setAttachmentSize({ photo, element, boxWidth, boxHeight, noZoom = true, message, pushDocumentSize, photoSize, size, canHaveVideoPlayer, noMinSize }) {
    const _isWebDocument = isWebDocument(photo);
    // if(_isWebDocument && pushDocumentSize === undefined) {
    //   pushDocumentSize = true;
    // }
    if (!photoSize && !size) {
        photoSize = choosePhotoSize(photo, boxWidth, boxHeight, undefined, pushDocumentSize);
    }
    // console.log('setAttachmentSize', photo, photo.sizes[0].bytes, div);
    const isDocument = (photo === null || photo === void 0 ? void 0 : photo._) === 'document';
    if (size) {
    }
    else if (isDocument || _isWebDocument) {
        size = makeMediaSize(photo.w || photoSize.w || 512, photo.h || photoSize.h || 512);
    }
    else {
        size = makeMediaSize(photoSize.w || 100, photoSize.h || 100);
    }
    let boxSize = makeMediaSize(boxWidth, boxHeight);
    boxSize = size = size.aspect(boxSize, noZoom);
    let isFit = true;
    if (!noMinSize && (!isDocument || ['video', 'gif'].includes(photo.type) || _isWebDocument)) {
        const minSideSize = MIN_SIDE_SIZE;
        if (boxSize.width < minSideSize && boxSize.height < minSideSize) { // make at least one side this big
            boxSize = size = size.aspectCovered(makeMediaSize(minSideSize, minSideSize));
        }
        if (message &&
            (message.message ||
                message.factcheck ||
                message.reply_to_mid ||
                message.media.webpage ||
                (message.replies && message.replies.pFlags.comments && message.replies.channel_id.toChatId() !== REPLIES_HIDDEN_CHANNEL_ID))) { // make sure that bubble block is human-readable
            if (boxSize.width < EXPAND_TEXT_WIDTH) {
                boxSize = makeMediaSize(EXPAND_TEXT_WIDTH, boxSize.height);
                isFit = false;
            }
        }
        const minWidth = (photo === null || photo === void 0 ? void 0 : photo.type) === 'video' && canHaveVideoPlayer ? MIN_VIDEO_SIDE_SIZE : MIN_IMAGE_WIDTH;
        if ( /* isFit &&  */boxSize.width < minWidth && message) { // if image is too narrow
            boxSize = makeMediaSize(minWidth, boxSize.height);
            isFit = false;
        }
    }
    // if(element instanceof SVGForeignObjectElement) {
    //   element.setAttributeNS(null, 'width', '' + w);
    //   element.setAttributeNS(null, 'height', '' + h);
    //   //console.log('set dimensions to svg element:', element, w, h);
    // } else {
    element.style.width = boxSize.width + 'px';
    element.style.height = boxSize.height + 'px';
    // }
    return { photoSize, size, isFit };
}
