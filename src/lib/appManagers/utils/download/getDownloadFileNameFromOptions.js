import { getFileNameByLocation } from '@backend/fileName';
export default function getDownloadFileNameFromOptions(options) {
    return getFileNameByLocation(options.location, options);
}
