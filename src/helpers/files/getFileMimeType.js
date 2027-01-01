import { EXTENSION_MIME_TYPE_MAP, MIME_TYPE_ALIASES } from '@environment/mimeTypeMap';
import backend from '@backend';
export default function getFileMimeType(file) {
    var _a;
    const isDomFile = typeof Blob !== 'undefined' && file instanceof Blob;
    const rawMimeType = isDomFile ? file.type : (backend.model.media.mimeType(file) ?? file.type);
    const mimeType = (rawMimeType || '').toLowerCase();
    const normalizedMimeType = MIME_TYPE_ALIASES[mimeType] || mimeType;
    if (normalizedMimeType && normalizedMimeType !== 'application/octet-stream') {
        return normalizedMimeType;
    }
    const fileName = 'name' in file ? file.name : backend.model.media.documentName(file);
    const extension = (_a = fileName === null || fileName === void 0 ? void 0 : fileName.split('.').pop()) === null || _a === void 0 ? void 0 : _a.toLowerCase();
    return EXTENSION_MIME_TYPE_MAP[extension] || normalizedMimeType;
}
export function normalizeFileMimeType(file) {
    const mimeType = getFileMimeType(file);
    if (!mimeType || mimeType === file.type) {
        return file;
    }
    return new File([file], file.name, {
        type: mimeType,
        lastModified: file.lastModified
    });
}
