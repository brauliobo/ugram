import backend from '@backend';
import {WallpaperKind} from '@backend/model';

export const BACKGROUND_COLORS = [
    '#E6EBEE',
    '#B2CEE1',
    '#008DD0',
    '#C6E7CB',
    '#C4E1A6',
    '#60B16E',
    '#CCD0AF',
    '#A6A997',
    '#7A7072',
    '#FDD7AF',
    '#FDB76E',
    '#DD8851'
];
export const needBlur = (wallPaper, respectPattern = true) => {
    return backend.model.wallpaper.isBlur(wallPaper) && (!respectPattern || !backend.model.wallpaper.isPattern(wallPaper));
};
export function getWallPaperColorHex(wallPaper) {
    var _a;
    const color = (_a = wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper.settings) === null || _a === void 0 ? void 0 : _a.background_color;
    return typeof color === 'number' ? '#' + color.toString(16).padStart(6, '0') : undefined;
}
export function isColorWallPaper(wallPaper) {
    return backend.model.wallpaper.kind(wallPaper) === WallpaperKind.SOLID && getWallPaperColorHex(wallPaper) !== undefined;
}
export function createColorWallPaper(hex) {
    return backend.model.wallpaper.createColorWallPaper(hex);
}
export function subscribeToChatBackgroundSettings(settingsAdapter, listener, lifecycle) {
    return settingsAdapter.subscribe(listener, lifecycle);
}
