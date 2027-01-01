import backend from '@backend';
import {WebFileKind} from '@backend/model';

export default function getWebFileLocation(geo, width, height, zoom) {
    return backend.model.input.webFileLocation({
        kind: WebFileKind.GEO_POINT,
        geo,
        width,
        height,
        zoom,
        scale: window.devicePixelRatio
    });
}
