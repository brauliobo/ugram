import { getEnvironment } from '@environment/utils';
import assumeType from '@helpers/assumeType';
import { isDocumentHlsQualityFile } from '@lib/hls/common';
const QUALITY_FILE_NAME_PREFIX = 'mtproto:';
const FALLBACK_BANDWIDTH = 1000000;
const FALLBACK_WIDTH = 1280;
const FALLBACK_HEIGHT = 720;
export function createHlsVideoSource(
// message: Message.message
altDocs) {
    // const altDocs = getAltDocsFromMessage(message);
    let qualityEntries = getQualityFilesEntries(altDocs);
    if (!getEnvironment().IS_AV1_SUPPORTED) {
        qualityEntries = qualityEntries.filter((entry) => entry.codec !== 'av01');
    }
    if (!qualityEntries.length)
        return null;
    qualityEntries.sort((a, b) => a.bandwidth - b.bandwidth);
    let hlsFileSource = '#EXTM3U\n';
    for (const qualityEntry of qualityEntries) {
        const { w, h, bandwidth, url } = qualityEntry;
        hlsFileSource += `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${w}x${h}\n`;
        hlsFileSource += url + '\n';
    }
    hlsFileSource += '\n#EXT-X-ENDLIST';
    return hlsFileSource;
}
export function getQualityFilesEntries(altDocs) {
    if (!(altDocs === null || altDocs === void 0 ? void 0 : altDocs.length))
        return [];
    const videoAttributes = getVideoAttributesFromAltDocs(altDocs);
    const qualityURLs = getQualityURLsFromAltDocs(altDocs);
    return Object.entries(videoAttributes).map(([id, attr]) => {
        const { w = FALLBACK_WIDTH, h = FALLBACK_HEIGHT, duration = 0, video_codec: codec } = attr;
        const { size } = altDocs.find((doc) => doc.id.toString() === id);
        const bandwidth = (duration > 0 ? size / duration * 8 : FALLBACK_BANDWIDTH) | 0;
        return {
            id,
            w,
            h,
            duration,
            bandwidth,
            url: qualityURLs[id],
            codec
        };
    });
}
function getVideoAttributesFromAltDocs(altDocs) {
    var _a;
    const result = {};
    for (const doc of altDocs) {
        const videoAttribute = (_a = doc === null || doc === void 0 ? void 0 : doc.attributes) === null || _a === void 0 ? void 0 : _a.find((attr) => attr._ === 'documentAttributeVideo');
        if (!videoAttribute)
            continue;
        assumeType(videoAttribute);
        result[doc.id] = videoAttribute;
    }
    return result;
}
function getQualityURLsFromAltDocs(altDocs) {
    const result = {};
    for (const doc of altDocs) {
        if (!isDocumentHlsQualityFile(doc))
            continue;
        result[getTargetDocIdForQualityFile(doc)] = getURLForQualityFile(doc);
    }
    return result;
}
function getURLForQualityFile(doc) {
    return `hls_quality_file/${doc.id}`;
}
function getTargetDocIdForQualityFile(doc) {
    var _a;
    const fileNameAttribute = (_a = doc.attributes) === null || _a === void 0 ? void 0 : _a.find((attr) => attr._ === 'documentAttributeFilename');
    assumeType(fileNameAttribute);
    const rawFileName = doc.file_name || (fileNameAttribute === null || fileNameAttribute === void 0 ? void 0 : fileNameAttribute.file_name);
    return rawFileName === null || rawFileName === void 0 ? void 0 : rawFileName.slice(QUALITY_FILE_NAME_PREFIX.length);
}
