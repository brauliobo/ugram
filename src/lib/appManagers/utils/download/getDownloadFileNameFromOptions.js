import { getFileNameByLocation } from '@helpers/fileName';
export default function getDownloadFileNameFromOptions(options) {
    return getFileNameByLocation(options.location, options);
}
