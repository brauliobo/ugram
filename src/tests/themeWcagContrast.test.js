import {describe, expect, it} from 'vitest';
import {
  ensureContrast,
  ensureContrastAgainstAll,
  getContrastRatio,
  hexToRgb,
  pickContrastingTextColor,
  relativeLuminance,
  rgbaToRgb,
  WCAG_AA_LARGE,
  WCAG_AA_NORMAL
} from '@helpers/color';
import themeController, {colorMap} from '@helpers/themeController';
import {SETTINGS_INIT} from '@config/state';
import {getAccentPresetsForBase, presetThemeId, presetToThemeSettings} from '@config/themePresets';
import {baseThemeTlForKind} from '@helpers/localSettings/wallPaper';

const BASE_THEME_NAMES = ['day', 'night', 'tinted', 'light'];

const CLOUD_AND_CUSTOM_ACCENTS = [
  {label: 'duck green (#7cd068)', color: 0x7cd068},
  {label: 'bright sage green (#74c365)', color: 0x74c365},
  {label: 'pastel lime (#83d66c)', color: 0x83d66c},
  {label: 'neon lime (#a8e05f)', color: 0xa8e05f},
  {label: 'sunny yellow (#f5c542)', color: 0xf5c542},
  {label: 'gold yellow (#edb400)', color: 0xedb400},
  {label: 'bright cyan (#4dd0e1)', color: 0x4dd0e1},
  {label: 'telegram cyan (#00c2ed)', color: 0x00c2ed},
  {label: 'night purple (#8774e1)', color: 0x8774e1},
  {label: 'classic blue (#3390ec)', color: 0x3390ec},
  {label: 'pink (#ff6b9d)', color: 0xff6b9d},
  {label: 'orange (#ff9800)', color: 0xff9800},
  {label: 'pure white (#ffffff)', color: 0xffffff},
  {label: 'pure black (#000000)', color: 0x000000},
  {label: 'mid gray (#808080)', color: 0x808080}
];

function readThemeVars(el) {
  const get = (name) => el.style.getPropertyValue('--' + name).trim();
  return {
    surface: get('surface-color'),
    background: get('background-color'),
    messageBg: get('message-background-color'),
    primaryText: get('primary-text-color'),
    secondaryText: get('secondary-text-color'),
    primary: get('primary-color'),
    link: get('link-color'),
    danger: get('danger-color'),
    green: get('green-color'),
    secondaryColor: get('secondary-color'),
    primaryActiveBg: get('primary-active-bg'),
    darkPrimaryActiveBg: get('dark-primary-active-bg'),
    onPrimaryActive: get('on-primary-active-color'),
    onPrimaryActiveMuted: get('on-primary-active-muted-color'),
    onPrimaryActiveSubtleBg: get('on-primary-active-subtle-bg'),
    onPrimary: get('on-primary-color'),
    dangerActiveBg: get('danger-active-bg'),
    onDanger: get('on-danger-color'),
    messageOutBg: get('message-out-background-color'),
    messageOutPrimary: get('message-out-primary-color')
  };
}

function parseRgbaString(rgbaStr) {
  const match = rgbaStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if(!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] !== undefined ? Number(match[4]) : 1];
}

function assertFullThemeWcagAA(vars, {themeName, label, isNight, hasMessageColors = true}) {
  const ctx = `${themeName} / ${label}`;
  const surfaces = [
    ['surface-color', vars.surface],
    ['background-color', vars.background],
    ['message-background-color', vars.messageBg]
  ];

  // 1. All semantic text / link / status colors against every surface & backdrop
  for(const [bgName, bgHex] of surfaces) {
    expect(getContrastRatio(vars.primaryText, bgHex), `${ctx}: primary-text (${vars.primaryText}) on ${bgName} (${bgHex})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(vars.secondaryText, bgHex), `${ctx}: secondary-text (${vars.secondaryText}) on ${bgName} (${bgHex})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(vars.primary, bgHex), `${ctx}: primary (${vars.primary}) on ${bgName} (${bgHex})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(vars.link, bgHex), `${ctx}: link (${vars.link}) on ${bgName} (${bgHex})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(vars.danger, bgHex), `${ctx}: danger (${vars.danger}) on ${bgName} (${bgHex})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(vars.green, bgHex), `${ctx}: green (${vars.green}) on ${bgName} (${bgHex})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  }

  // 2. Active chatlist row (.chatlist-chat.active), primary buttons, and filled badges
  expect(getContrastRatio(vars.onPrimaryActive, vars.primaryActiveBg), `${ctx}: on-primary-active (${vars.onPrimaryActive}) on primary-active-bg (${vars.primaryActiveBg})`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  expect(getContrastRatio(vars.primaryActiveBg, vars.onPrimaryActive), `${ctx}: inverted active badge text (${vars.primaryActiveBg}) on ${vars.onPrimaryActive}`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  expect(getContrastRatio(vars.onPrimaryActive, vars.darkPrimaryActiveBg), `${ctx}: button hover text (${vars.onPrimaryActive}) on dark-primary-active-bg (${vars.darkPrimaryActiveBg})`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);

  // 3. Muted icon & subtle pill badge inside active chatlist row
  const mutedRgba = parseRgbaString(vars.onPrimaryActiveMuted);
  expect(mutedRgba, `${ctx}: valid on-primary-active-muted-color`).not.toBeNull();
  const activeBgRgb = hexToRgb(vars.primaryActiveBg);
  const compositedMutedIcon = rgbaToRgb(mutedRgba, activeBgRgb);
  expect(getContrastRatio(compositedMutedIcon, activeBgRgb), `${ctx}: muted icon on active row`)
    .toBeGreaterThanOrEqual(WCAG_AA_LARGE);

  const subtleBgRgba = parseRgbaString(vars.onPrimaryActiveSubtleBg);
  expect(subtleBgRgba, `${ctx}: valid on-primary-active-subtle-bg`).not.toBeNull();
  const compositedDirectBadgeBg = rgbaToRgb(subtleBgRgba, activeBgRgb);
  expect(getContrastRatio(vars.onPrimaryActive, compositedDirectBadgeBg), `${ctx}: direct badge text on subtle pill in active row`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);

  // 4. Adaptive ink on raw --primary-color and --danger-color
  expect(getContrastRatio(vars.onPrimary, vars.primary), `${ctx}: on-primary (${vars.onPrimary}) on raw primary (${vars.primary})`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  expect(getContrastRatio(vars.onDanger, vars.danger), `${ctx}: on-danger (${vars.onDanger}) on raw danger (${vars.danger})`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);

  // 5. Reaction badge (--danger-active-bg) and muted unread badge (--secondary-color)
  expect(getContrastRatio('#ffffff', vars.dangerActiveBg), `${ctx}: #ffffff on danger-active-bg (${vars.dangerActiveBg})`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  expect(getContrastRatio('#ffffff', vars.secondaryColor), `${ctx}: #ffffff on muted badge secondary-color (${vars.secondaryColor})`)
    .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);

  // 6. Outgoing message bubble text & status contrast
  if(hasMessageColors) {
    const outText = isNight ? '#ffffff' : vars.primaryText;
    expect(getContrastRatio(outText, vars.messageOutBg), `${ctx}: outgoing message text (${outText}) on message-out-bg (${vars.messageOutBg})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(vars.messageOutPrimary, vars.messageOutBg), `${ctx}: message-out-primary (${vars.messageOutPrimary}) on message-out-bg (${vars.messageOutBg})`)
      .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  }
}

describe('WCAG 2.1 color helpers', () => {
  it('computes exact WCAG 2.1 relative luminance and contrast ratios', () => {
    expect(relativeLuminance([0, 0, 0])).toBe(0);
    expect(relativeLuminance([255, 255, 255])).toBeCloseTo(1, 6);
    expect(getContrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(getContrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    // Symmetry
    expect(getContrastRatio('#7cd068', '#ffffff')).toBeCloseTo(getContrastRatio('#ffffff', '#7cd068'), 6);
    // The user-reported bright green on white was ~1.9:1 (severe WCAG failure)
    expect(getContrastRatio('#ffffff', '#7cd068')).toBeLessThan(2.2);
  });

  it('pickContrastingTextColor guarantees >= 4.5:1 across the entire RGB gamut', () => {
    for(let r = 0; r <= 255; r += 51) {
      for(let g = 0; g <= 255; g += 51) {
        for(let b = 0; b <= 255; b += 51) {
          const ink = pickContrastingTextColor([r, g, b]);
          expect(getContrastRatio(ink, [r, g, b])).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        }
      }
    }
    // Prefers crisp white on dark colors, switches to dark ink on bright duck green/yellow
    expect(pickContrastingTextColor('#1672cf')).toBe('#ffffff');
    expect(pickContrastingTextColor('#7cd068')).toBe('#111111');
    expect(pickContrastingTextColor('#edb400')).toBe('#111111');
  });

  it('ensureContrast preserves passing colors and adjusts failing colors to >= 4.5:1', () => {
    expect(ensureContrast('#00488f', '#ffffff', WCAG_AA_NORMAL)).toBe('#00488f');
    const adjustedGreen = ensureContrast('#7cd068', '#ffffff', WCAG_AA_NORMAL, {prefer: 'darker'});
    expect(getContrastRatio(adjustedGreen, '#ffffff')).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);

    const adjustedMulti = ensureContrastAgainstAll('#8774e1', ['#212121', '#181818'], WCAG_AA_NORMAL, {prefer: 'lighter'});
    expect(getContrastRatio(adjustedMulti, '#212121')).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    expect(getContrastRatio(adjustedMulti, '#181818')).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
  });
});

describe('WCAG 2.1 AA validation across all base theme colorMap definitions', () => {
  for(const themeName of BASE_THEME_NAMES) {
    it(`base colorMap.${themeName} satisfies WCAG 2.1 AA (>= 4.5:1)`, () => {
      const palette = colorMap[themeName];
      const surfaces = [palette['surface-color'], palette['background-color'], palette['message-background-color']];

      for(const bg of surfaces) {
        expect(getContrastRatio(palette['primary-text-color'], bg)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(palette['secondary-text-color'], bg)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(palette['primary-color'], bg)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(palette['link-color'], bg)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(palette['danger-color'], bg)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(palette['green-color'], bg)).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
      }

      // Muted badge text contrast (#ffffff on secondary-color)
      expect(getContrastRatio('#ffffff', palette['secondary-color'])).toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
    });
  }
});

describe('WCAG 2.1 AA validation across all applied theme variants', () => {
  it('validates all 4 default factory themes (day, night, tinted, light)', () => {
    for(const theme of SETTINGS_INIT.themes) {
      const el = document.createElement('div');
      themeController.applyTheme(theme, el, false);
      const vars = readThemeVars(el);
      assertFullThemeWcagAA(vars, {
        themeName: theme.name,
        label: 'factory default',
        isNight: themeController.isNightThemeName(theme.name)
      });
    }
  });

  it('validates every built-in accent preset across all 4 base themes', () => {
    for(const themeName of BASE_THEME_NAMES) {
      const baseTheme = themeController.getBaseThemeKindForName(themeName);
      const isNight = themeController.isNightThemeName(themeName);
      const presets = getAccentPresetsForBase(baseTheme);
      expect(presets.length).toBeGreaterThan(0);

      for(const preset of presets) {
        const settings = presetToThemeSettings(preset, baseTheme);
        const syntheticTheme = {
          _: 'theme',
          id: `preset:${preset.id}`,
          name: themeName,
          settings: [settings]
        };
        const el = document.createElement('div');
        themeController.applyTheme(syntheticTheme, el, false);
        const vars = readThemeVars(el);
        assertFullThemeWcagAA(vars, {
          themeName,
          label: `preset #${preset.id} (0x${preset.accent_color.toString(16)})`,
          isNight
        });
      }
    }
  });

  it('validates bright cloud themes, duck green, and extreme custom/system accents across all 4 base themes', () => {
    for(const themeName of BASE_THEME_NAMES) {
      const baseTheme = themeController.getBaseThemeKindForName(themeName);
      const isNight = themeController.isNightThemeName(themeName);

      for(const accent of CLOUD_AND_CUSTOM_ACCENTS) {
        const syntheticTheme = {
          _: 'theme',
          id: `cloud:${accent.color.toString(16)}`,
          name: themeName,
          settings: [{
            _: 'themeSettings',
            pFlags: {},
            base_theme: {_: baseThemeTlForKind(baseTheme)},
            accent_color: accent.color,
            message_colors: [accent.color]
          }]
        };
        const el = document.createElement('div');
        themeController.applyTheme(syntheticTheme, el, false);
        const vars = readThemeVars(el);
        assertFullThemeWcagAA(vars, {
          themeName,
          label: accent.label,
          isNight
        });
      }
    }
  });

  it('finalizes all WCAG tokens even when a theme omits message_colors', () => {
    for(const themeName of BASE_THEME_NAMES) {
      const baseTheme = themeController.getBaseThemeKindForName(themeName);
      const isNight = themeController.isNightThemeName(themeName);
      const syntheticTheme = {
        _: 'theme',
        id: 'cloud:no-msg-colors',
        name: themeName,
        settings: [{
          _: 'themeSettings',
          pFlags: {},
          base_theme: {_: baseThemeTlForKind(baseTheme)},
          accent_color: 0x7cd068
        }]
      };
      const el = document.createElement('div');
      themeController.applyTheme(syntheticTheme, el, false);
      const vars = readThemeVars(el);
      assertFullThemeWcagAA(vars, {
        themeName,
        label: 'duck green without message_colors',
        isNight,
        hasMessageColors: false
      });
    }
  });

  it('derives WCAG-compliant primary-active-bg and on-primary-color in direct applyAppColor calls', () => {
    for(const isNight of [false, true]) {
      for(const hex of ['#7cd068', '#edb400', '#00c2ed', '#8774e1', '#3390ec', '#ffffff', '#000000']) {
        const button = document.createElement('button');
        themeController.applyAppColor({
          name: 'primary-color',
          element: button,
          hex,
          isNight,
          darkenAlpha: 0.04,
          saveToCache: false
        });
        const activeBg = button.style.getPropertyValue('--primary-active-bg').trim();
        const darkActiveBg = button.style.getPropertyValue('--dark-primary-active-bg').trim();
        const onPrimaryActive = button.style.getPropertyValue('--on-primary-active-color').trim();
        const onPrimary = button.style.getPropertyValue('--on-primary-color').trim();

        expect(getContrastRatio(onPrimaryActive, activeBg), `applyAppColor(${hex}, isNight=${isNight}) activeBg=${activeBg}`)
          .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(onPrimaryActive, darkActiveBg), `applyAppColor(${hex}, isNight=${isNight}) darkActiveBg=${darkActiveBg}`)
          .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
        expect(getContrastRatio(onPrimary, hex), `applyAppColor(${hex}, isNight=${isNight}) onPrimary=${onPrimary}`)
          .toBeGreaterThanOrEqual(WCAG_AA_NORMAL);
      }
    }
  });
});
