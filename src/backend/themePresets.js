/*
 * Accent-color presets ported from Telegram iOS' ThemeColorPresets.swift.
 * See submodules/SettingsUI/Sources/Themes/ThemeColorPresets.swift in TelegramMessenger/Telegram-iOS
 * for the upstream definitions; the index numbers are kept identical so a preset can be
 * recognised across platforms.
 *
 * Each preset is a (accent, bubble gradient, optional pattern wallpaper) bundle. Tapping a preset
 * applies it to the *currently active* AppTheme via themeController.applyAccentPreset — the four
 * built-in default AppThemes (`day` / `night` / `light` / `tinted`) keep their factory look as a
 * separate "no preset" choice.
 */
import {hsvToRgb, rgbToHsv} from '@backend/color';
import { BaseThemeKind } from '@backend/model/kinds.js';
// dayClassic — tweb's `day` AppTheme. iOS dayClassicColorPresets, indices 101..107.
const dayClassicAccentPresets = [
    { id: 106, accentColor: 0xf55783, messageColors: [0xd6f5ff, 0xc9fdfe], wallpaper: { intensity: 50, colors: [0x8dc0eb, 0xb9d1ea, 0xc6b1ef, 0xebd7ef] } },
    { id: 102, accentColor: 0xff5fa9, messageColors: [0xfff4d7], wallpaper: { intensity: 50, colors: [0xeaa36e, 0xf0e486, 0xf29ebf, 0xe8c06e] } },
    { id: 104, accentColor: 0x5a9e29, messageColors: [0xfff8df], wallpaper: { intensity: 50, colors: [0x7fc289, 0xe4d573, 0xafd677, 0xf0c07a] } },
    { id: 101, accentColor: 0x7e5fe5, messageColors: [0xf5e2ff], wallpaper: { intensity: 50, colors: [0xe4b2ea, 0x8376c2, 0xeab9d9, 0xb493e6] } },
    { id: 107, accentColor: 0x2cb9ed, messageColors: [0xadf7b5, 0xfcff8b], wallpaper: { intensity: 50, colors: [0x1a2e1a, 0x47623c, 0x222e24, 0x314429] } },
    { id: 103, accentColor: 0x199972, messageColors: [0xfffec7], wallpaper: { intensity: 50, colors: [0xdceb92, 0x8fe1d6, 0x67a3f2, 0x85d685] } },
    { id: 105, accentColor: 0xda90d9, messageColors: [0x94fff9, 0xccffc7], wallpaper: { intensity: 50, colors: [0xffc3b2, 0xe2c0ff, 0xffe7b2] } }
];
// `light` AppTheme = baseThemeDay. iOS dayColorPresets — no wallpaper, gradient bubbles only.
const dayAccentPresets = [
    { id: 101, accentColor: 0x0088ff, messageColors: [0x0088ff, 0xff53f4] },
    { id: 102, accentColor: 0x00b09b, messageColors: [0xaee946, 0x00b09b] },
    { id: 103, accentColor: 0xd33213, messageColors: [0xf9db00, 0xd33213] },
    { id: 104, accentColor: 0xea8ced, messageColors: [0xea8ced, 0x00c2ed] }
];
// `night` AppTheme. iOS nightColorPresets — index 101 is commented out upstream,
// presets carry dark pattern wallpapers (intensity stored positive; sign is applied via `dark: true`).
const nightAccentPresets = [
    { id: 102, accentColor: 0x00b09b, messageColors: [0xaee946, 0x00b09b], wallpaper: { dark: true, intensity: 35, colors: [0xe4b2ea, 0x8376c2, 0xeab9d9, 0xb493e6] } },
    { id: 103, accentColor: 0xd33213, messageColors: [0xf9db00, 0xd33213], wallpaper: { dark: true, intensity: 40, colors: [0xfec496, 0xdd6cb9, 0x962fbf, 0x4f5bd5] } },
    { id: 104, accentColor: 0xea8ced, messageColors: [0xea8ced, 0x00c2ed], wallpaper: { dark: true, intensity: 30, colors: [0x8adbf2, 0x888dec, 0xe39fea, 0x679ced] } }
];
const BASE_COLOR_RGB = {
    blue: 0x0088ff,
    cyan: 0x00c2ed,
    green: 0x29b327,
    pink: 0xeb6ca4,
    orange: 0xf08200,
    purple: 0x9472ee,
    red: 0xd33213,
    yellow: 0xedb400,
    gray: 0x6d839e
};
const BASE_COLOR_INDEX = {
    blue: 10, cyan: 11, green: 12, pink: 13, orange: 14, purple: 15, red: 16, yellow: 17, gray: 18
};
// iOS `colorFor(baseTheme:)` (PresentationThemeSettings.swift L532): blue is brightened on
// night base (0x0088ff → 0x3e88f7); other bases (incl. nightAccent/tinted) leave it as-is.
function baseColorAccent(name, base) {
    if (base === BaseThemeKind.NIGHT && name === 'blue')
        return 0x3e88f7;
    return BASE_COLOR_RGB[name];
}
// Per base-color wallpaper presets for nightAccent (Dark) — verbatim from iOS
// DefaultDarkTintedPresentationTheme.swift L11–38 (PresentationThemeBaseColor.colorWallpaper).
// Gradient stops are deliberately dark muted variants of the hue, with intensity 40 (positive,
// overlay mode) so the pattern reads against the dark gradient. Black/white/sentinels return nil.
const TINTED_BASE_WALLPAPERS = {
    blue: { intensity: 40, colors: [0x1e3557, 0x182036, 0x1c4352, 0x16263a], dark: true },
    cyan: { intensity: 40, colors: [0x1e3557, 0x151a36, 0x1c4352, 0x2a4541], dark: true },
    green: { intensity: 40, colors: [0x2d4836, 0x172b19, 0x364331, 0x103231], dark: true },
    pink: { intensity: 40, colors: [0x2c0b22, 0x290020, 0x160a22, 0x3b1834], dark: true },
    orange: { intensity: 40, colors: [0x2c211b, 0x442917, 0x22191f, 0x3b2714], dark: true },
    purple: { intensity: 40, colors: [0x3a1c3a, 0x24193c, 0x392e3e, 0x1a1632], dark: true },
    red: { intensity: 40, colors: [0x2c211b, 0x44332a, 0x22191f, 0x3b2d36], dark: true },
    yellow: { intensity: 40, colors: [0x2c2512, 0x45360b, 0x221d08, 0x3b2f13], dark: true },
    gray: { intensity: 40, colors: [0x1c2731, 0x1a1c25, 0x27303b, 0x1b1b21], dark: true }
};
// HSV "withMultiplied" — direct port of iOS UIColor.withMultiplied(hue:saturation:brightness:).
// Each channel is independently scaled; saturation/value clamp at 1.0. Hue wraps mod 360.
function withMul(rgbInt, hMul, sMul, vMul) {
    const r = (rgbInt >> 16) & 0xff, g = (rgbInt >> 8) & 0xff, b = rgbInt & 0xff;
    const hsv = rgbToHsv(r, g, b);
    const out = hsvToRgb((hsv[0] * hMul) % 360, Math.min(1, hsv[1] * sMul), Math.min(1, hsv[2] * vMul));
    return (out[0] << 16) | (out[1] << 8) | out[2];
}
// iOS DefaultDarkTintedPresentationTheme.swift:88-91 — outgoing bubble gradient for Dark Blue.
// When a custom accent is picked but bubbleColors is empty, iOS derives a 2-stop gradient:
//   bottomColor = accent.withMultiplied(1.019, 0.731, 0.59)  ← muted, ~59% brightness
//   topColor    = bottomColor.withMultiplied(0.966, 0.61, 0.98)
// We use the same formula so plain base-color picks (cyan, green, …) get a proper bubble fill
// instead of a blinding solid-accent rectangle.
function darkBubbleColors(accent) {
    const bottom = withMul(accent, 1.019, 0.731, 0.59);
    const top = withMul(bottom, 0.966, 0.61, 0.98);
    return [top, bottom];
}
// Find the BaseColorName closest to `accentRgb` in plain RGB Euclidean distance. Used by
// applyNewTheme on tinted to pick a per-accent dark wallpaper as the blend target — so cloud
// themes with e.g. orange accents blend toward iOS' orange dark gradient, not always navy.
export function nearestTintedBaseColor(accentRgb) {
    const ar = (accentRgb >> 16) & 0xff, ag = (accentRgb >> 8) & 0xff, ab = accentRgb & 0xff;
    let bestName = 'blue';
    let bestDist = Infinity;
    Object.keys(BASE_COLOR_RGB).forEach((name) => {
        const c = BASE_COLOR_RGB[name];
        const cr = (c >> 16) & 0xff, cg = (c >> 8) & 0xff, cb = c & 0xff;
        const d = Math.pow((cr - ar), 2) + Math.pow((cg - ag), 2) + Math.pow((cb - ab), 2);
        if (d < bestDist) {
            bestDist = d;
            bestName = name;
        }
    });
    return bestName;
}
export function tintedBaseWallpaperFor(baseColor) {
    return TINTED_BASE_WALLPAPERS[baseColor];
}
function baseColorPreset(name, base) {
    const accent = baseColorAccent(name, base);
    // For night-class bases (tinted/Dark, night/Night) iOS auto-derives the outgoing bubble pair
    // from the accent — without this the bubble renders as a blinding solid-accent rectangle on a
    // dark theme (most visible on bright accents like cyan/yellow).
    const isDarkBase = base === BaseThemeKind.TINTED || base === BaseThemeKind.NIGHT;
    return {
        id: BASE_COLOR_INDEX[name],
        accentColor: accent,
        messageColors: isDarkBase ? darkBubbleColors(accent) : [accent],
        // For nightAccent (Dark) iOS pairs each base color with a dedicated dark-muted wallpaper —
        // see DefaultDarkTintedPresentationTheme.swift `colorWallpaper`. Other bases skip the
        // wallpaper override so the picker only swaps accent + bubbles (matches iOS behavior:
        // .day / .dayClassic / .night use their own wallpaper logic, not this map).
        wallpaper: base === BaseThemeKind.TINTED ? TINTED_BASE_WALLPAPERS[name] : undefined
    };
}
// Per-base picker contents, matching the iOS ThemePickerController layout (lines 184-225).
// Order: curated combo presets first (when present), then base colors. The "default" / factory-
// reset choice is a separate UI element rendered in GeneralSettingsTab.vue, not part of this list.
const BASE_COLORS_DARK = ['blue', 'cyan', 'green', 'pink', 'orange', 'purple', 'red', 'yellow', 'gray'];
const BASE_COLORS_NIGHT = ['blue', 'cyan', 'green', 'pink', 'orange', 'purple', 'red', 'yellow']; // gray excluded
const BASE_COLORS_DAY = ['blue', 'cyan', 'green', 'pink', 'orange', 'purple', 'red', 'yellow', 'gray'];
export function getAccentPresetsForBase(base) {
    switch (base) {
        case BaseThemeKind.CLASSIC:
            // dayClassic — 7 curated combos + 9 base colors.
            return [...dayClassicAccentPresets, ...BASE_COLORS_DAY.map((c) => baseColorPreset(c, base))];
        case BaseThemeKind.NIGHT:
            // night — 3 curated combos (with vivid wallpapers) + 8 base colors (no gray).
            return [...nightAccentPresets, ...BASE_COLORS_NIGHT.map((c) => baseColorPreset(c, base))];
        case BaseThemeKind.DAY:
            // day — 4 curated combos (no wallpaper) + 9 base colors.
            return [...dayAccentPresets, ...BASE_COLORS_DAY.map((c) => baseColorPreset(c, base))];
        case BaseThemeKind.TINTED:
            // nightAccent ("Dark") — NO curated combos in iOS, just 9 base colors. Total 9 + default = 10.
            return BASE_COLORS_DARK.map((c) => baseColorPreset(c, base));
        default:
            return [];
    }
}
export function presetThemeId(preset) {
    return 'preset:' + preset.id;
}

export const DEFAULT_PALETTES = [
  {
    base: BaseThemeKind.CLASSIC,
    accentColor: 0x3390ec,
    messageColors: [0x5ca853],
    wallpaper: {intensity: 50, colors: [0xdbddbb, 0x6ba587, 0xd5d88d, 0x88b884]},
    highlightingColor: 'hsla(86.4, 43.846153%, 45.117647%, .4)'
  },
  {
    base: BaseThemeKind.NIGHT,
    accentColor: 0x8774e1,
    messageColors: [0x8774e1],
    wallpaper: {dark: true, intensity: 50, colors: [0xfec496, 0xdd6cb9, 0x962fbf, 0x4f5bd5]},
    highlightingColor: 'hsla(299.142857, 44.166666%, 37.470588%, .4)'
  },
  {
    ...baseColorPreset('blue', BaseThemeKind.TINTED),
    base: BaseThemeKind.TINTED,
    highlightingColor: 'hsla(258.461538, 50%, 65.490196%, .4)'
  },
  {
    base: BaseThemeKind.DAY,
    accentColor: 0x2d7ed5,
    messageColors: [0x2d7ed5],
    wallpaper: {intensity: 50, colors: [0xb1e0fa, 0x82b0d8, 0xa0d8e8, 0xe5f0f8]},
    highlightingColor: 'hsla(210, 67.741935%, 50.588235%, .4)'
  }
];
