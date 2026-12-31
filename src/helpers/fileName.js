import backend from '@backend';
import {FileLocationKind} from '@backend/model';

const FILENAME_JOINER = '_';
export function getFileNameByLocation(location, options) {
    const fileName = ''; // (options?.fileName || '').split('.');
    const ext = fileName[fileName.length - 1] || '';
    let str;
    switch (backend.model.media.fileLocationKind(location)) {
        case FileLocationKind.PHOTO: {
            str = ['photo', fileName[0], location.id, location.thumb_size].filter(Boolean).join(FILENAME_JOINER);
            break;
        }
        case FileLocationKind.DOCUMENT: {
            str = ['document', fileName[0], location.id, location.thumb_size].filter(Boolean).join(FILENAME_JOINER);
            break;
        }
        case FileLocationKind.PEER_PHOTO:
            str = ['peerPhoto', location.photo_id, backend.model.media.isLocationBig(location) ? 'big' : 'small'].join(FILENAME_JOINER);
            break;
        case FileLocationKind.STICKER_SET_THUMB: {
            const id = location.stickerset.id ||
                location.stickerset.short_name ||
                location.stickerset.emoticon ||
                location.stickerset._;
            str = ['stickerSetThumb', id, location.thumb_version].join(FILENAME_JOINER);
            break;
        }
        case FileLocationKind.GENERIC: {
            str = [location.volume_id, location.local_id].join(FILENAME_JOINER);
            break;
        }
        case FileLocationKind.WEB_FILE: {
            str = ['webFile', location.url].join(FILENAME_JOINER);
            break;
        }
        case FileLocationKind.WEB_GEO_POINT: {
            const geoPoint = location.geo_point;
            str = ['geoPoint', geoPoint.lat, geoPoint.long, location.w, location.h, location.zoom, location.scale].join(FILENAME_JOINER);
            break;
        }
        default: {
            console.error('Unrecognized location:', location);
            str = '';
            break;
        }
    }
    return str + ((options === null || options === void 0 ? void 0 : options.downloadId) ? '_download' : '') + (ext ? '.' + ext : ext);
}
export function getFileURL(type, options) {
    // console.log('getFileURL', location);
    // const perf = performance.now();
    const encoded = encodeURIComponent(JSON.stringify(options));
    // console.log('getFileURL encode:', performance.now() - perf, encoded);
    return /* '/' +  */ type + '/' + encoded;
}
