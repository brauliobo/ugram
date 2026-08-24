export default function canSeeMessageMedia(message) {
    const media = message === null || message === void 0 ? void 0 : message.media;
    if (!media) {
        return false;
    }
    if (media.ttl_seconds) {
        // const {document} = (media as MessageMedia.messageMediaDocument);
        // if(!document || (document as Document.document).type !== 'voice') {
        //   return false;
        // }
        return false;
    }
    return true;
}
