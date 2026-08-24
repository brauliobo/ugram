import assumeType from '@helpers/assumeType';
import { logger } from '@lib/logger';
export const QUALITY_FILE_MIME_TYPE = 'application/x-mpegurl';
export const ctx = self;
export const log = logger('HLS');
export const swLog = logger('SW-HLS');
export function isDocumentHlsQualityFile(doc) {
    assumeType(doc);
    return (doc === null || doc === void 0 ? void 0 : doc.mime_type) === QUALITY_FILE_MIME_TYPE;
}
