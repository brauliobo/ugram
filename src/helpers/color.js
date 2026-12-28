import clamp from '@helpers/number/clamp';
/**
 * https://stackoverflow.com/a/54070620/6758968
 * r, g, b in [0, 255]
 * @returns h in [0,360) and s, v in [0,1]
 */
export function rgbToHsv(r, g, b) {
    r /= 255, g /= 255, b /= 255;
    const v = Math.max(r, g, b), c = v - Math.min(r, g, b);
    const h = c && ((v === r) ? (g - b) / c : ((v == g) ? 2 + (b - r) / c : 4 + (r - g) / c));
    return [60 * (h < 0 ? h + 6 : h), v && c / v, v];
}
/**
 * https://stackoverflow.com/a/54024653/6758968
 * @param h [0, 360]
 * @param s [0, 1]
 * @param v [0, 1]
 * @returns r, g, b in [0, 255]
 */
export function hsvToRgb(h, s, v) {
    const f = (n, k = (n + h / 60) % 6) => Math.round((v - v * s * Math.max(Math.min(k, 4 - k, 1), 0)) * 255);
    return [f(5), f(3), f(1)];
}
/**
 * @returns h [0, 360], s [0, 100], l [0, 100], a [0, 1]
 */
export function rgbaToHsla(r, g, b, a = 1) {
    r /= 255, g /= 255, b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s;
    const l = (max + min) / 2;
    if (max === min) {
        h = s = 0; // achromatic
    }
    else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r:
                h = (g - b) / d + (g < b ? 6 : 0);
                break;
            case g:
                h = (b - r) / d + 2;
                break;
            case b:
                h = (r - g) / d + 4;
                break;
        }
        h /= 6;
    }
    return {
        h: h * 360,
        s: s * 100,
        l: l * 100,
        a
    };
}
export function hslaToString(hsla) {
    return `hsla(${hsla.h}, ${hsla.s}%, ${hsla.l}%, ${hsla.a})`;
}
// * https://stackoverflow.com/a/9493060/6758968
/**
 * Converts an HSL color value to RGB. Conversion formula
 * adapted from http://en.wikipedia.org/wiki/HSL_color_space.
 *
 * @param   {number}  h       The hue [0, 360]
 * @param   {number}  s       The saturation [0, 1]
 * @param   {number}  l       The lightness [0, 1]
 * @return  {Array}           The RGB representation [0, 255]
 */
export function hslaToRgba(h, s, l, a) {
    h /= 360, s /= 100, l /= 100;
    let r, g, b;
    if (s === 0) {
        r = g = b = l; // achromatic
    }
    else {
        const hue2rgb = function hue2rgb(p, q, t) {
            if (t < 0)
                t += 1;
            if (t > 1)
                t -= 1;
            if (t < 1 / 6)
                return p + (q - p) * 6 * t;
            if (t < 1 / 2)
                return q;
            if (t < 2 / 3)
                return p + (q - p) * (2 / 3 - t) * 6;
            return p;
        };
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3);
        g = hue2rgb(p, q, h);
        b = hue2rgb(p, q, h - 1 / 3);
    }
    return [r, g, b, a].map((v) => Math.round(v * 255));
}
export function hslaStringToRgba(hsla) {
    const splitted = hsla.slice(5, -1).split(', ');
    const alpha = +splitted.pop();
    const arr = splitted.map((val) => {
        if (val.endsWith('%')) {
            return +val.slice(0, -1);
        }
        return +val;
    });
    return hslaToRgba(arr[0], arr[1], arr[2], alpha);
}
export function hexaToRgba(hexa) {
    const arr = [];
    const offset = hexa[0] === '#' ? 1 : 0;
    if (hexa.length === (5 + offset)) {
        hexa = (offset ? '#' : '') + '0' + hexa.slice(offset);
    }
    if (hexa.length === (3 + offset)) {
        for (let i = offset; i < hexa.length; ++i) {
            arr.push(parseInt(hexa[i] + hexa[i], 16));
        }
    }
    else if (hexa.length === (4 + offset)) {
        for (let i = offset; i < (hexa.length - 1); ++i) {
            arr.push(parseInt(hexa[i] + hexa[i], 16));
        }
        arr.push(parseInt(hexa[hexa.length - 1], 16));
    }
    else {
        for (let i = offset; i < hexa.length; i += 2) {
            arr.push(parseInt(hexa.slice(i, i + 2), 16));
        }
    }
    return arr;
}
export function hexToRgb(hex) {
    return hexaToRgba(hex.slice(0, 7));
}
export function rgbIntToHex(int, alpha) {
    let str = `#${int.toString(16).padStart(6, '0')}`;
    if (alpha !== undefined) {
        str += `${Math.floor(alpha * 255).toString(16).padStart(2, '0')}`;
    }
    return str;
}
export function hexaToHsla(hexa) {
    const rgba = hexaToRgba(hexa);
    return rgbaToHsla(rgba[0], rgba[1], rgba[2], rgba[3]);
}
export function rgbaToHexa(rgba) {
    return '#' + rgba.map((v) => ('0' + v.toString(16)).slice(-2)).join('');
}
export function hslaStringToHexa(hsla) {
    return rgbaToHexa(hslaStringToRgba(hsla));
}
export function hslaStringToHex(hsla) {
    return hslaStringToHexa(hsla).slice(0, -2);
}
/**
 * @param weight [0, 1]
 */
export function mixColors(color1, color2, weight) {
    const out = new Array(3);
    for (let i = 0; i < 3; ++i) {
        const v1 = color1[i], v2 = color2[i];
        out[i] = Math.floor(v2 + (v1 - v2) * weight);
    }
    return out;
}
export function computePerceivedBrightness(color) {
    return (color[0] * 0.2126 + color[1] * 0.7152 + color[2] * 0.0722) / 255;
}
export function getAverageColor(color1, color2) {
    return color1.map((v, i) => Math.round((v + color2[i]) / 2));
}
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
export function changeBrightness(color, amount) {
    return color.map((v) => clamp(Math.round(v * amount), 0, 255));
}
export function getHexColorFromTelegramColor(color) {
    const hex = (color < 0 ? 0xFFFFFF + color : color).toString(16);
    return '#' + (hex.length >= 6 ? hex : '0'.repeat(6 - hex.length) + hex);
}
export function getRgbColorFromTelegramColor(color) {
    return hexToRgb(getHexColorFromTelegramColor(color));
}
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
    if (!settings)
        return [];
    return [
        settings.background_color,
        settings.second_background_color,
        settings.third_background_color,
        settings.fourth_background_color
    ]
        .filter((color, index) => color != null && (index === 0 || color !== 0))
        .map(getHexColorFromTelegramColor);
}
export function getColorsFromWallPaper(wallPaper) {
    return getWallPaperColors(wallPaper).join(',');
}
export function rgbaToRgb(rgba, bg) {
    const a = rgba[3];
    return rgba.slice(0, 3).map((color, idx) => {
        return clamp(Math.round((a * (color / 255) + ((1 - a) * (bg[idx] / 255))) * 255), 0, 255);
    });
}
export function calculateLuminance(rgb) {
    const [r, g, b] = rgb;
    const luminance = (0.2126 * r / 255 + 0.7152 * g / 255 + 0.0722 * b / 255);
    return luminance;
}
export const WCAG_AA_NORMAL = 4.5;
export const WCAG_AA_LARGE = 3.0;

/**
 * WCAG 2.1 relative luminance — sRGB-gamma–linearized, unlike the cheaper non-linear
 * `calculateLuminance` / `computePerceivedBrightness`. Use this when you need
 * real contrast math (e.g. clamping a colour to a contrast ratio against white).
 * @param rgb r, g, b in [0, 255]
 */
export function relativeLuminance(rgb) {
  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow(((c + 0.055) / 1.055), 2.4);
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

function normalizeColorToRgb(color) {
  if(typeof color === 'string') {
    return hexToRgb(color);
  }
  return color;
}

function isHexColor(value) {
  return typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value);
}

/**
 * WCAG 2.1 contrast ratio between two colours (`#rgb`/`#rrggbb` or `[r, g, b]`).
 * Returns a number in `[1, 21]`.
 */
export function getContrastRatio(color1, color2) {
  const l1 = relativeLuminance(normalizeColorToRgb(color1));
  const l2 = relativeLuminance(normalizeColorToRgb(color2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks a high-contrast foreground ink (`light` vs `dark` / `fallbackDark`) for `bgColor`.
 * Prefers `light` (`#ffffff`) whenever it satisfies `minContrast`, otherwise switches to
 * dark ink (guaranteeing >= 4.58:1 across the entire sRGB gamut with `#ffffff` / `#000000`).
 */
export function pickContrastingTextColor(bgColor, {
  light = '#ffffff',
  dark = '#111111',
  fallbackDark = '#000000',
  minContrast = WCAG_AA_NORMAL
} = {}) {
  const lightRatio = getContrastRatio(light, bgColor);
  if(lightRatio >= minContrast) {
    return light;
  }

  const darkRatio = getContrastRatio(dark, bgColor);
  if(darkRatio >= minContrast) {
    return dark;
  }

  const fallbackRatio = getContrastRatio(fallbackDark, bgColor);
  if(fallbackRatio >= lightRatio && fallbackRatio >= darkRatio) {
    return fallbackDark;
  }
  return darkRatio > lightRatio ? dark : light;
}

function adjustLightnessForContrast(hsl, bgRgb, minContrast, direction) {
  const toHex = (l) => rgbaToHexa(hslaToRgba(hsl.h, hsl.s, clamp(l, 0, 100), 1).slice(0, 3));
  const endpointL = direction === 'darker' ? 0 : 100;
  const endpointHex = toHex(endpointL);
  const endpointRatio = getContrastRatio(endpointHex, bgRgb);
  if(endpointRatio < minContrast) {
    return {hex: endpointHex, ratio: endpointRatio, met: false};
  }

  let lo = direction === 'darker' ? 0 : hsl.l;
  let hi = direction === 'darker' ? hsl.l : 100;
  for(let i = 0; i < 24; ++i) {
    const mid = (lo + hi) / 2;
    const ratio = getContrastRatio(toHex(mid), bgRgb);
    if(direction === 'darker') {
      if(ratio >= minContrast) lo = mid;
      else hi = mid;
    } else {
      if(ratio >= minContrast) hi = mid;
      else lo = mid;
    }
  }

  let bestL = direction === 'darker' ? lo : hi;
  let bestHex = toHex(bestL);
  let bestRatio = getContrastRatio(bestHex, bgRgb);
  // Nudge past 8-bit integer rounding boundary if needed
  const step = direction === 'darker' ? -0.25 : 0.25;
  while(bestRatio < minContrast && bestL > 0 && bestL < 100) {
    bestL = clamp(bestL + step, 0, 100);
    bestHex = toHex(bestL);
    bestRatio = getContrastRatio(bestHex, bgRgb);
  }

  return {hex: bestHex, ratio: bestRatio, met: bestRatio >= minContrast};
}

/**
 * Adjusts `fgHex` in HSL lightness (preserving hue and saturation) until its WCAG 2.1
 * contrast ratio against `bgHex` reaches at least `minContrast`. Colors that already
 * satisfy `minContrast` pass through unchanged.
 */
export function ensureContrast(fgHex, bgHex, minContrast = WCAG_AA_NORMAL, {prefer = 'auto'} = {}) {
  if(!isHexColor(fgHex) || !isHexColor(bgHex)) {
    return fgHex;
  }

  const fgRgb = hexToRgb(fgHex);
  const bgRgb = hexToRgb(bgHex);
  if(getContrastRatio(fgRgb, bgRgb) >= minContrast) {
    return fgHex;
  }

  const hsl = rgbaToHsla(fgRgb[0], fgRgb[1], fgRgb[2], 1);
  const bgLum = relativeLuminance(bgRgb);
  const firstDir = prefer === 'auto' ? (bgLum < 0.5 ? 'lighter' : 'darker') : prefer;
  const first = adjustLightnessForContrast(hsl, bgRgb, minContrast, firstDir);
  if(first.met) {
    return first.hex;
  }

  const secondDir = firstDir === 'lighter' ? 'darker' : 'lighter';
  const second = adjustLightnessForContrast(hsl, bgRgb, minContrast, secondDir);
  if(second.met || second.ratio > first.ratio) {
    return second.hex;
  }
  return first.hex;
}

/**
 * Adjusts `fgHex` until it achieves at least `minContrast` against EVERY background
 * in `bgHexList`. Returns `fgHex` unchanged if it already passes against all of them.
 */
export function ensureContrastAgainstAll(fgHex, bgHexList, minContrast = WCAG_AA_NORMAL, {prefer = 'auto'} = {}) {
  if(!isHexColor(fgHex) || !Array.isArray(bgHexList) || !bgHexList.length) {
    return fgHex;
  }

  const validBgs = bgHexList.filter(isHexColor);
  if(!validBgs.length) {
    return fgHex;
  }

  const allPass = validBgs.every((bg) => getContrastRatio(fgHex, bg) >= minContrast);
  if(allPass) {
    return fgHex;
  }

  let resolvedPrefer = prefer;
  if(resolvedPrefer === 'auto') {
    const avgLum = validBgs.reduce((sum, bg) => sum + relativeLuminance(hexToRgb(bg)), 0) / validBgs.length;
    resolvedPrefer = avgLum < 0.5 ? 'lighter' : 'darker';
  }

  // Sort backgrounds from hardest-to-contrast (closest luminance in target direction) to easiest
  const sortedBgs = validBgs.slice().sort((a, b) => {
    const la = relativeLuminance(hexToRgb(a));
    const lb = relativeLuminance(hexToRgb(b));
    return resolvedPrefer === 'lighter' ? lb - la : la - lb;
  });

  let current = fgHex;
  for(const bg of sortedBgs) {
    current = ensureContrast(current, bg, minContrast, {prefer: resolvedPrefer});
  }
  return current;
}
/**
 * Scales a `#rrggbb` colour toward black until its WCAG relative luminance is
 * ≤ `maxL`, preserving hue (the r:g:b ratios). Colours already at/below `maxL`
 * pass through unchanged; non-`#rrggbb` input is returned untouched.
 */
export function darkenToMaxLuminance(hex, maxL) {
    if (!/^#[0-9a-f]{6}$/i.test(hex))
        return hex;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    if (relativeLuminance([r, g, b]) <= maxL)
        return hex;
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) {
        const f = (lo + hi) / 2;
        if (relativeLuminance([r * f, g * f, b * f]) > maxL)
            hi = f;
        else
            lo = f;
    }
    const c = (v) => Math.round(v * lo).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
}
export function getTextColor(luminance) {
    return luminance > 0.5 ? [0, 0, 0] : [255, 255, 255];
}
export function calculateOpacity(luminance, targetContrast) {
    const targetTextLuminance = luminance > 0.5 ? 0 : 1;
    const adaptiveOpacity = (luminance - targetTextLuminance + targetContrast) / targetContrast;
    const opacity = +Math.max(0.5, Math.min(0.64, adaptiveOpacity)).toFixed(2);
    return opacity;
}
