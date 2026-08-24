import { HistoryItem } from '@components/mediaEditor/context';
import StickerType from '@config/stickerType';
import { IS_FIREFOX } from '@environment/userAgent';
import { hexaToHsla } from '@helpers/color';
import { logger } from '@lib/logger';
export const log = logger('Media editor');
export const delay = (timeout) => new Promise((resolve) => setTimeout(resolve, timeout));
export function distance(p1, p2) {
    return Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
}
export function snapToViewport(ratio, vw, vh) {
    if (vw / ratio > vh)
        vw = vh * ratio;
    else
        vh = vw / ratio;
    return [vw, vh];
}
export function getSnappedViewportsScale(ratio, vw1, vh1, vw2, vh2) {
    [vw1, vh1] = snapToViewport(ratio, vw1, vh1);
    [vw2, vh2] = snapToViewport(ratio, vw2, vh2);
    return Math.max(vw1 / vw2, vh1 / vh2);
}
export function getContrastColor(color) {
    return hexaToHsla(color).l < 80 ? '#ffffff' : '#000000';
}
// const isPureObject = (obj: any) => [Object.prototype, null].includes(Object.getPrototypeOf(obj));
const isObject = (obj) => obj instanceof Object;
const COMPARISON_ERROR = 0.001;
export function approximateDeepEqual(x, y) {
    if (typeof x === 'number' && typeof y === 'number')
        return Math.abs(x - y) < COMPARISON_ERROR;
    if (x === y)
        return true;
    if (x instanceof Array && y instanceof Array)
        return x.length === y.length && x
            .every((value, idx) => approximateDeepEqual(value, y[idx]));
    if (isObject(x) && isObject(y))
        return Array
            .from(new Set([...Object.keys(x), ...Object.keys(y)]))
            .every(key => approximateDeepEqual(x[key], y[key]));
    return false;
}
export function processHistoryItem(item, mediaState) {
    const path = [...item.path].reverse();
    if (!(path === null || path === void 0 ? void 0 : path.length))
        return;
    let obj = mediaState;
    while (path.length > 1)
        obj = obj[path.pop()];
    let key = path.pop();
    if (obj instanceof Array) {
        key = key;
        if (item.findBy)
            key = obj.findIndex((value) => (value === null || value === void 0 ? void 0 : value.id) === item.findBy.id);
        if (key === -1)
            key = obj.length;
        if (item.newValue === HistoryItem.RemoveArrayItem)
            obj.splice(key, 0, item.oldValue);
        else if (item.oldValue === HistoryItem.RemoveArrayItem)
            obj.splice(key, 1);
        else
            obj[key] = item.oldValue;
    }
    else {
        obj[key] = item.oldValue;
    }
}
export function traverseObjectDeep(obj) {
    if (obj instanceof Array)
        obj.forEach(val => traverseObjectDeep(val));
    else if (obj instanceof Object)
        Object.values(obj).forEach(val => traverseObjectDeep(val));
}
export function cleanupWebGl(gl) {
    var _a;
    (_a = gl.getExtension('WEBGL_lose_context')) === null || _a === void 0 ? void 0 : _a.loseContext();
}
export const availableQualityHeights = [
    240,
    360,
    480,
    600, // non-standard, but prevents big quality jumps
    720,
    1080
];
export function snapToAvailableQuality(videoHeight) {
    const ALLOWED_THRESHOLD = 0.8;
    for (let i = availableQualityHeights.length - 1; i > 0; i--) {
        const higher = availableQualityHeights[i], lower = availableQualityHeights[i - 1];
        const diff = higher - lower;
        if (videoHeight > lower + diff * ALLOWED_THRESHOLD)
            return higher;
    }
    return availableQualityHeights[0];
}
export function checkIfHasAnimatedStickers(layers) {
    return !!layers.find((layer) => {
        var _a;
        const stickerType = (_a = layer.sticker) === null || _a === void 0 ? void 0 : _a.sticker;
        return stickerType === StickerType.Lottie || (!IS_FIREFOX && stickerType === StickerType.WebM);
    });
}
;
export const fontInfoMap = {
    roboto: {
        fontFamily: '\'Roboto\'',
        fontWeight: 500,
        baseline: 0.75
    },
    suez: {
        fontFamily: '\'Suez One\'',
        fontWeight: 400,
        baseline: 0.75
    },
    bubbles: {
        fontFamily: '\'Rubik Bubbles\'',
        fontWeight: 400,
        baseline: 0.75
    },
    playwrite: {
        fontFamily: '\'Playwrite BE VLG\'',
        fontWeight: 400,
        baseline: 0.85
    },
    chewy: {
        fontFamily: '\'Chewy\'',
        fontWeight: 400,
        baseline: 0.75
    },
    courier: {
        fontFamily: '\'Courier Prime\'',
        fontWeight: 700,
        baseline: 0.65
    },
    fugaz: {
        fontFamily: '\'Fugaz One\'',
        fontWeight: 400,
        baseline: 0.75
    },
    sedan: {
        fontFamily: '\'Sedan\'',
        fontWeight: 400,
        baseline: 0.75
    }
};
export const textLayerInfoDefaults = {
    alignment: 'left',
    style: 'outline',
    color: '#ffffff',
    font: 'roboto',
    size: 40
};
export const brushDefaults = {
    brush: 'pen',
    color: '#fe4438',
    size: 18
};
