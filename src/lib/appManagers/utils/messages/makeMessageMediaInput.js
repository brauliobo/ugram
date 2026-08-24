import getDocumentInput from '@appManagers/utils/docs/getDocumentInput';
import getPhotoInput from '@appManagers/utils/photos/getPhotoInput';
export function makeMessageMediaInput(media) {
    var _a, _b, _c;
    if (!media)
        return;
    if (media._ === 'messageMediaPhoto' && ((_a = media.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo') {
        return {
            _: 'inputMediaPhoto',
            id: getPhotoInput(media.photo),
            pFlags: {
                spoiler: media.pFlags.spoiler
            },
            ttl_seconds: media.ttl_seconds
        };
    }
    if (media._ === 'messageMediaDocument' && ((_b = media.document) === null || _b === void 0 ? void 0 : _b._) === 'document') {
        return {
            _: 'inputMediaDocument',
            id: getDocumentInput(media.document),
            pFlags: {
                spoiler: media.pFlags.spoiler
            },
            video_cover: ((_c = media.video_cover) === null || _c === void 0 ? void 0 : _c._) === 'photo' ? getPhotoInput(media.video_cover) : undefined,
            ttl_seconds: media.ttl_seconds
        };
    }
    if (media._ === 'messageMediaContact') {
        return {
            _: 'inputMediaContact',
            user_id: media.user_id,
            phone_number: media.phone_number,
            first_name: media.first_name,
            last_name: media.last_name,
            vcard: media.vcard
        };
    }
    // Other types to be added...
}
export function makeMessageMediaInputForSuggestedPost(media) {
    var _a, _b;
    if (media && (media._ === 'messageMediaPhoto' && ((_a = media.photo) === null || _a === void 0 ? void 0 : _a._) === 'photo' ||
        media._ === 'messageMediaDocument' && ((_b = media.document) === null || _b === void 0 ? void 0 : _b._) === 'document'
    // media._ === 'messageMediaContact
    )) {
        return makeMessageMediaInput(media);
    }
}
