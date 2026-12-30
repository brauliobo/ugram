import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {compileScript, compileTemplate, parse} from '@vue/compiler-sfc';
import {afterEach, describe, expect, it} from 'vitest';
import {SETTINGS_INIT} from '@config/state';
import {
  INTERFACE_FONT_FAMILY_STACKS,
  INTERFACE_SCALE_DEFAULT,
  INTERFACE_SCALE_MAX,
  INTERFACE_SCALE_MIN,
  applyInterfaceAppearance,
  applyInterfaceAppearanceFromHint,
  applyInterfaceFontFamily,
  applyInterfaceScale,
  clampInterfaceScale,
  getInterfaceScaleProgress
} from '@helpers/interfaceAppearance';
import {THEME_HINT_KEY} from '@helpers/themeHint';
import {
  GENERAL_AUTO_NIGHT_OPTIONS,
  GENERAL_FONT_FAMILIES,
  GENERAL_THEME_CARDS,
  getAutoNightMode,
  resolveThemeForAutoNightMode
} from '@components/vueTabs/generalSettingsModel';
import {
  SETTINGS_DESKTOP_ROWS,
  SETTINGS_MAIN_ROWS,
  filterSettingsRows,
  matchesSettingsQuery
} from '@components/vueTabs/settingsModel';

const ROOT = process.cwd();
const readRepoFile = (relPath) => readFileSync(resolve(ROOT, relPath), 'utf8');

function createFakeRoot() {
  const props = new Map();
  return {
    style: {
      fontSize: '',
      setProperty: (key, value) => props.set(key, value),
      removeProperty: (key) => props.delete(key),
      getPropertyValue: (key) => props.get(key) || ''
    }
  };
}

describe('tdesktop Settings parity & default typography', () => {
  afterEach(() => {
    localStorage.removeItem(THEME_HINT_KEY);
  });

  it('calibrates SETTINGS_INIT defaults to tdesktop typography and appearance settings', () => {
    expect(SETTINGS_INIT.messagesTextSize).toBe(15);
    expect(SETTINGS_INIT.defaultInterfaceScale).toBe(true);
    expect(SETTINGS_INIT.interfaceScale).toBe(100);
    expect(SETTINGS_INIT.fontFamily).toBe('default');
    expect(SETTINGS_INIT.systemAccentColor).toBe(false);
  });

  it('clamps interface scale, resets on default toggle, and applies font family cleanly', () => {
    expect(clampInterfaceScale(50)).toBe(INTERFACE_SCALE_MIN);
    expect(clampInterfaceScale(200)).toBe(INTERFACE_SCALE_MAX);
    expect(clampInterfaceScale(113)).toBe(115);
    expect(clampInterfaceScale('not-a-number')).toBe(INTERFACE_SCALE_DEFAULT);

    expect(getInterfaceScaleProgress(INTERFACE_SCALE_MIN)).toBe(0);
    expect(getInterfaceScaleProgress(INTERFACE_SCALE_MAX)).toBe(100);

    const root = createFakeRoot();
    expect(applyInterfaceScale({defaultInterfaceScale: false, interfaceScale: 125}, root)).toBe(125);
    expect(root.style.fontSize).toBe('20px');

    expect(applyInterfaceScale({defaultInterfaceScale: true, interfaceScale: 125}, root)).toBe(100);
    expect(root.style.fontSize).toBe('16px');

    expect(applyInterfaceFontFamily('mono', root)).toBe('mono');
    expect(root.style.getPropertyValue('--ds-font-sans')).toBe(INTERFACE_FONT_FAMILY_STACKS.mono);

    expect(applyInterfaceFontFamily('default', root)).toBe('default');
    expect(root.style.getPropertyValue('--ds-font-sans')).toBe('');

    applyInterfaceAppearance({
      defaultInterfaceScale: false,
      interfaceScale: 110,
      fontFamily: 'inter'
    }, root);
    const restoredRoot = createFakeRoot();
    const restored = applyInterfaceAppearanceFromHint(restoredRoot);
    expect(restored).toEqual({
      defaultInterfaceScale: false,
      interfaceScale: 110,
      fontFamily: 'inter'
    });
    expect(restoredRoot.style.fontSize).toBe(`${16 * 1.1}px`);
    expect(restoredRoot.style.getPropertyValue('--ds-font-sans')).toBe(INTERFACE_FONT_FAMILY_STACKS.inter);
  });

  it('exposes tdesktop theme cards, font families, and auto-night mapping in generalSettingsModel', () => {
    expect(GENERAL_THEME_CARDS.map((card) => card.value)).toEqual(['day', 'light', 'tinted', 'night']);
    expect(GENERAL_FONT_FAMILIES.map((font) => font.value)).toEqual(['default', 'system', 'roboto', 'inter', 'mono']);
    expect(GENERAL_AUTO_NIGHT_OPTIONS.map((option) => option.value)).toEqual(['system', 'off', 'on']);

    expect(getAutoNightMode('system')).toBe('system');
    expect(getAutoNightMode('night')).toBe('on');
    expect(getAutoNightMode('tinted')).toBe('on');
    expect(getAutoNightMode('day')).toBe('off');
    expect(getAutoNightMode('light')).toBe('off');

    expect(resolveThemeForAutoNightMode('system', {dark: 'tinted', light: 'light'})).toBe('system');
    expect(resolveThemeForAutoNightMode('on', {dark: 'tinted', light: 'light'})).toBe('tinted');
    expect(resolveThemeForAutoNightMode('off', {dark: 'tinted', light: 'light'})).toBe('light');
    expect(resolveThemeForAutoNightMode('on', {})).toBe('night');
    expect(resolveThemeForAutoNightMode('off', {})).toBe('day');
  });

  it('reorganizes SettingsOverview sections in tdesktop order and filters across sections', () => {
    expect(SETTINGS_MAIN_ROWS.map((row) => row.id)).toEqual([
      'notifications',
      'privacy',
      'general',
      'folders',
      'data',
      'activeSessions',
      'powerSaving',
      'language'
    ]);
    expect(SETTINGS_DESKTOP_ROWS.map((row) => row.id)).toEqual([
      'speakers',
      'stickers',
      'quickReaction',
      'archive',
      'keyboard',
      'downloads'
    ]);

    const dict = {
      'AccountSettings.Notifications': 'Notifications and Sounds',
      'AccountSettings.Language': 'Language',
      'LanguageName': 'English',
      'Downloads': 'Downloads',
      'Settings.DefaultInterfaceScale': 'Default interface scale'
    };
    const t = (key) => dict[key] || key;

    expect(filterSettingsRows(SETTINGS_MAIN_ROWS, 'english', t).map((row) => row.id)).toEqual(['language']);
    expect(filterSettingsRows(SETTINGS_DESKTOP_ROWS, 'download', t).map((row) => row.id)).toEqual(['downloads']);
    expect(filterSettingsRows(SETTINGS_MAIN_ROWS, 'download', t)).toEqual([]);
    expect(matchesSettingsQuery(['Settings.DefaultInterfaceScale'], 'scale', t)).toBe(true);
    expect(matchesSettingsQuery(['Settings.DefaultInterfaceScale'], 'privacy', t)).toBe(false);
  });

  it('compiles all modified Settings SFCs as pure Vapor + Pug with zero hardcoded hex or font-family literals', () => {
    const files = [
      'src/components/vueTabs/InterfaceScaleControl.vue',
      'src/components/vueTabs/SettingsOverviewTab.vue',
      'src/components/vueTabs/GeneralSettingsTab.vue',
      'src/components/vueTabs/PrivacyAndSecurityTab.vue',
      'src/components/vueTabs/DataStorageTab.vue'
    ];

    for(const relPath of files) {
      const source = readRepoFile(relPath);
      const {descriptor, errors} = parse(source, {filename: relPath});
      expect(errors, relPath).toEqual([]);
      expect(Boolean(descriptor.scriptSetup), `${relPath} must use <script setup>`).toBe(true);
      expect(descriptor.template?.lang, `${relPath} must use Pug`).toBe('pug');

      const script = compileScript(descriptor, {id: relPath, vapor: true});
      expect(script.content, relPath).toContain('__vapor: true');

      const template = compileTemplate({
        filename: relPath,
        id: relPath,
        preprocessLang: descriptor.template.lang,
        source: descriptor.template.content,
        vapor: true
      });
      expect(template.errors, relPath).toEqual([]);

      const css = descriptor.styles.map((style) => style.content).join('\n');
      const hexMatches = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
      expect(hexMatches, `${relPath} raw hex colors: ${hexMatches.join(', ')}`).toEqual([]);

      const fontFamilyMatches = css.match(/\bfont-family\s*:/gi) || [];
      expect(fontFamilyMatches, `${relPath} raw font-family`).toEqual([]);
    }
  });
});
