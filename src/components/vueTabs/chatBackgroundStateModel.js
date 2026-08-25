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
    var _a, _b;
    const blur = (_b = (_a = wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper.settings) === null || _a === void 0 ? void 0 : _a.pFlags) === null || _b === void 0 ? void 0 : _b.blur;
    return !!(blur && (!respectPattern || !wallPaper.pFlags.pattern));
};
export function getWallPaperColorHex(wallPaper) {
    var _a;
    const color = (_a = wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper.settings) === null || _a === void 0 ? void 0 : _a.background_color;
    return typeof color === 'number' ? '#' + color.toString(16).padStart(6, '0') : undefined;
}
export function isColorWallPaper(wallPaper) {
    return (wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper._) === 'wallPaperNoFile' && getWallPaperColorHex(wallPaper) !== undefined;
}
export function createColorWallPaper(hex) {
    return {
        _: 'wallPaperNoFile',
        id: 0,
        pFlags: {},
        settings: {
            _: 'wallPaperSettings',
            background_color: parseInt(hex.slice(1), 16),
            pFlags: {}
        }
    };
}
export function subscribeToChatBackgroundSettings(settingsAdapter, listener, lifecycle) {
    return settingsAdapter.subscribe(listener, lifecycle);
}
