import backend from '@backend';
import {getHexColorFromTelegramColor} from '@helpers/color';

// Telegram sends 1–4 gradient stops as flagged optional ints (absent ⇒ the field
// is omitted ⇒ undefined; present ⇒ the value, which may be 0). The first stop,
// background_color, is the base fill and is kept whenever present — even a pure
// black 0 (so a solid-black wallpaper survives). A 0 in any LATER slot is a "no
// further colour" sentinel, NOT a real black stop: every cloud *day* theme ships
// its solid-white wallpaper as background_color 0xffffff + second_background_color
// 0 (verified against the live default themes — their baseThemeDay entries carry
// no pattern and no intensity). Keeping that trailing 0 paints a white→black
// gradient instead of the intended flat white, so later zero stops are dropped.
export function getWallPaperColors(wallPaper) {
    const settings = wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper.settings;
    return backend.model.wallpaper.backgroundColors(settings)
        .filter((color, index) => color != null && (index === 0 || color !== 0))
        .map(getHexColorFromTelegramColor);
}
export function getColorsFromWallPaper(wallPaper) {
    return getWallPaperColors(wallPaper).join(',');
}
