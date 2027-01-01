import {hsvToRgb, rgbToHsv} from '@backend/color';
import {changeBrightness, computePerceivedBrightness} from '@helpers/color';

export function getAccentColor(baseHsv, baseColor, elementColor) {
    const hsvTemp3 = rgbToHsv(...baseColor);
    const hsvTemp4 = rgbToHsv(...elementColor);
    const dist = Math.min(1.5 * hsvTemp3[1] / baseHsv[1], 1);
    hsvTemp3[0] = Math.min(360, hsvTemp4[0] - hsvTemp3[0] + baseHsv[0]);
    hsvTemp3[1] = Math.min(1, hsvTemp4[1] * baseHsv[1] / hsvTemp3[1]);
    hsvTemp3[2] = Math.min(1, (hsvTemp4[2] / hsvTemp3[2] + dist - 1) * baseHsv[2] / dist);
    if (hsvTemp3[2] < 0.3) {
        return elementColor;
    }
    return hsvToRgb(...hsvTemp3);
}
export function changeColorAccent(baseHsv, accentHsv, color, isDarkTheme) {
    const colorHsv = rgbToHsv(...color);
    const diffH = Math.min(Math.abs(colorHsv[0] - baseHsv[0]), Math.abs(colorHsv[0] - baseHsv[0] - 360));
    if (diffH > 30) {
        return color;
    }
    const dist = baseHsv[1] ? Math.min(1.5 * colorHsv[1] / baseHsv[1], 1) : 0;
    colorHsv[0] = Math.min(360, colorHsv[0] + accentHsv[0] - baseHsv[0]);
    colorHsv[1] = baseHsv[1] ? Math.min(1, colorHsv[1] * accentHsv[1] / baseHsv[1]) : 0;
    colorHsv[2] = baseHsv[2] ? Math.min(1, colorHsv[2] * (1 - dist + dist * accentHsv[2] / baseHsv[2])) : 0;
    let newColor = hsvToRgb(...colorHsv);
    const origBrightness = computePerceivedBrightness(color);
    const newBrightness = computePerceivedBrightness(newColor);
    // We need to keep colors lighter in dark themes and darker in light themes
    const needRevertBrightness = isDarkTheme ? origBrightness > newBrightness : origBrightness < newBrightness;
    if (needRevertBrightness && newBrightness > 0) {
        const amountOfNew = 0.6;
        const fallbackAmount = (1 - amountOfNew) * origBrightness / newBrightness + amountOfNew;
        newColor = changeBrightness(newColor, fallbackAmount);
    }
    return newColor;
}
