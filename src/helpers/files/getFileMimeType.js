import { EXTENSION_MIME_TYPE_MAP, MIME_TYPE_ALIASES } from '@environment/mimeTypeMap';
export default function getFileMimeType(file) {
    var _a;
    const rawMimeType = 'mime_type' in file ? file.mime_type : file.type;
    const mimeType = (rawMimeType || '').toLowerCase();
    const normalizedMimeType = MIME_TYPE_ALIASES[mimeType] || mimeType;
    if (normalizedMimeType && normalizedMimeType !== 'application/octet-stream') {
        return normalizedMimeType;
    }
    const fileName = 'name' in file ? file.name : file.file_name;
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
