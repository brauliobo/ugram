import { getFileNameByLocation } from '@backend/fileName';
import isWebFileLocation from '@appManagers/utils/webFiles/isWebFileLocation';
export default function getThumbKey(media) {
    var _a;
    if (isWebFileLocation(media)) {
        return getFileNameByLocation(media);
    }
    return media._ + ((_a = media.id) !== null && _a !== void 0 ? _a : media.url);
}
