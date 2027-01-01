import { makeMediaSize } from '@helpers/mediaSize';
import {getCurrentMessageTargets} from '@helpers/mediaSizes';
import {getMessageTargets} from '@/ugram/ux/messageGeometry';
import backend from '@backend';
import {SpecialPeerKind} from '@backend/model';
export function getStoryAttachmentSize(storySize, withReplies = false) {
    if (!withReplies) {
        return storySize;
    }
    const captionMin = getMessageTargets(storySize.height <= getMessageTargets('mobile').mediaMax ? 'mobile' : 'desktop').captionMin;
    return makeMediaSize(
        Math.min(storySize.height, Math.max(storySize.width, captionMin)),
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
export function setAttachmentAspectRatio(element, width, height) {
    if (width > 0 && height > 0) {
        element.style.setProperty('--message-attachment-aspect-ratio', `${width} / ${height}`);
    }
}
export function setAttachmentLayoutWidth(parent, attachment) {
    const width = attachment.style.width;
    if (width) {
        parent.style.setProperty('--message-attachment-width', width);
    }
}
export default function setAttachmentSize({ photo, element, boxWidth, boxHeight, noZoom = true, message, pushDocumentSize, photoSize, size, canHaveVideoPlayer, noMinSize }) {
    const _isWebDocument = backend.model.media.isWebDocument(photo);
    // if(_isWebDocument && pushDocumentSize === undefined) {
    //   pushDocumentSize = true;
    // }
    if (!photoSize && !size) {
        photoSize = backend.model.media.choosePhotoSize(photo, boxWidth, boxHeight, undefined, pushDocumentSize);
    }
    // console.log('setAttachmentSize', photo, photo.sizes[0].bytes, div);
    const isDocument = backend.model.media.isDocument(photo);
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
        const targets = getCurrentMessageTargets();
        const minSideSize = targets.mediaMin;
        if (boxSize.width < minSideSize && boxSize.height < minSideSize) { // make at least one side this big
            boxSize = size = size.aspectCovered(makeMediaSize(minSideSize, minSideSize));
        }
        if (message &&
            (backend.model.message.text(message) ||
                message.factcheck ||
                backend.model.message.replyInfo(message)?.messageId ||
                backend.model.message.attachment(message)?.webpage ||
                (backend.model.message.hasComments(message) && backend.model.peer.specialKind(backend.model.message.repliesInfo(message)?.discussionPeerId) !== SpecialPeerKind.HIDDEN_REPLIES))) { // make sure that bubble block is human-readable
            const captionMin = Math.min(targets.captionMin, boxWidth);
            if (boxSize.width < captionMin) {
                boxSize = makeMediaSize(captionMin, boxSize.height);
                isFit = false;
            }
        }
        const minWidth = (photo === null || photo === void 0 ? void 0 : photo.type) === 'video' && canHaveVideoPlayer ? targets.fileMin : targets.mediaMin;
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
    setAttachmentAspectRatio(element, boxSize.width, boxSize.height);
    // }
    return { photoSize, size, isFit };
}
