import type {WallPaper} from '@layer';
import {CALM_DEFAULT_BACKGROUND_ID, isCalmDefaultWallpaper, isFactoryDefaultPatternWallpaper, migrateFactoryDefaultWallpaperForSwift} from '@config/app';
import {SETTINGS_INIT} from '@config/state';
import {getUgramPolicy} from '@/ugram/features/registry';
import {getNextUgramLocalFilterId, isUgramLocalFilterId, markUgramLocalFilter} from '@/ugram/features/localFilters';
import {buildMessageShotFilename} from '@/ugram/features/messageShot';
import {applyUgramUx, getUgramUxPreset} from '@/ugram/ux';
import {compileShadowHide, createShadowHideRule, importShadowHideRules, matchesShadowHide} from '@/ugram/features/shadowHide';
import {getForwardFlags} from '@/ugram/features/messageTools';
import {isRecordExpired} from '@/ugram/features/retention';

describe('ugram ghost policy', () => {
  test('defaults stay opt-in', () => {
    expect(getUgramPolicy(SETTINGS_INIT.ugram)).toEqual({
      suppressReadReceipts: false,
      suppressReadMetrics:  false,
      suppressMessageViews: false,
      suppressStoryViews:   false,
      suppressTyping:       false,
      suppressOnline:       false
    });
  });

  test('ghost toggles suppress the matching outbound signals', () => {
    expect(getUgramPolicy({
      ...SETTINGS_INIT.ugram,
      ghostMode: {
        hideReadReceipts: true,
        hideStories: true,
        hideTyping: true,
        hideOnline: true
      }
    })).toEqual({
      suppressReadReceipts: true,
      suppressReadMetrics: true,
      suppressMessageViews: true,
      suppressStoryViews: true,
      suppressTyping: true,
      suppressOnline: true
    });
  });
});

describe('ugram local filters', () => {
  test('allocates ids outside the Telegram folder range', () => {
    expect(isUgramLocalFilterId(2)).toBe(false);
    expect(isUgramLocalFilterId(10000)).toBe(true);
    expect(getNextUgramLocalFilterId([])).toBe(10000);
    expect(getNextUgramLocalFilterId([{id: 10003}])).toBe(10004);
    expect(markUgramLocalFilter({id: 10000} as any).ugramLocal).toBe(true);
  });
});

describe('ugram message shot', () => {
  test('names the export from peer and mid', () => {
    expect(buildMessageShotFilename(123 as PeerId, 456)).toBe('ugram-message-123-456.png');
  });
});

describe('ugram ux control plane', () => {
  test('defaults to the TelegramSwift reference', () => {
    expect(getUgramUxPreset(SETTINGS_INIT.ugram).id).toBe('swift');
  });

  test('applies root attributes and classes', () => {
    const root = document.createElement('div');
    applyUgramUx(SETTINGS_INIT.ugram, root);

    expect(root.dataset.ugramUxPreset).toBe('swift');
    expect(root.classList.contains('is-ugram-ux-swift')).toBe(true);
    expect(root.dataset.ugramUxDensity).toBeTruthy();
    expect(root.dataset.ugramUxMotion).toBeTruthy();
  });

  test('applies Swift shell tokens and clears them for another preset', () => {
    const root = document.createElement('div');
    const swift = applyUgramUx(SETTINGS_INIT.ugram, root);

    expect(root.style.getPropertyValue('--ugram-ux-shell-titlebar-height')).toBe('52px');
    expect(root.style.getPropertyValue('--ugram-ux-shell-background')).toBe(swift.preset.css['--ugram-ux-shell-background']);
    expect(root.style.getPropertyValue('--ugram-ux-shell-font-family')).toContain('-apple-system');

    applyUgramUx({...SETTINGS_INIT.ugram, ux: {...SETTINGS_INIT.ugram.ux, preset: 'webk'}}, root);

    expect(root.style.getPropertyValue('--ugram-ux-shell-titlebar-height')).toBe('');
    expect(root.style.getPropertyValue('--ugram-ux-chat-list-row-height')).toBe('72px');
  });

  test('toggles streamer mode on the root', () => {
    const root = document.createElement('div');
    applyUgramUx({...SETTINGS_INIT.ugram, appearance: {...SETTINGS_INIT.ugram.appearance, streamerMode: true}}, root);
    expect(root.classList.contains('ugram-ux-streamer')).toBe(true);
  });
});

describe('ugram calm wallpaper migration', () => {
  test('converts only the exact factory pattern sentinel', () => {
    const factoryWallpaper = SETTINGS_INIT.themes.find((theme) => theme.name === 'night')?.settings?.find((settings) => settings.base_theme._ === 'baseThemeNight')?.wallpaper;
    expect(factoryWallpaper).toBeDefined();
    if(!factoryWallpaper) return;

    expect(isFactoryDefaultPatternWallpaper(factoryWallpaper)).toBe(true);

    const calmWallpaper = migrateFactoryDefaultWallpaperForSwift(factoryWallpaper, true, true);
    expect(calmWallpaper).toBeDefined();
    expect(calmWallpaper?._).toBe('wallPaperNoFile');
    expect(isCalmDefaultWallpaper(calmWallpaper)).toBe(true);
    expect(migrateFactoryDefaultWallpaperForSwift(calmWallpaper, true, true)).toBe(calmWallpaper);
    expect((calmWallpaper as WallPaper.wallPaperNoFile).id).toBe(CALM_DEFAULT_BACKGROUND_ID);
    expect((calmWallpaper as WallPaper.wallPaperNoFile).pFlags.dark).toBe(true);
    expect((calmWallpaper as WallPaper.wallPaperNoFile).settings?.intensity).toBe(0);
    expect((calmWallpaper as WallPaper.wallPaperNoFile).settings?.background_color).toBe(0x162230);
    expect((factoryWallpaper as WallPaper.wallPaper).slug).toBe('pattern');
    expect(factoryWallpaper.settings?.intensity).toBe(-50);
  });

  test('preserves selected pattern wallpapers and leaves non-Swift rendering available', () => {
    const factoryWallpaper = SETTINGS_INIT.themes.find((theme) => theme.name === 'night')?.settings?.find((settings) => settings.base_theme._ === 'baseThemeNight')?.wallpaper;
    expect(factoryWallpaper).toBeDefined();
    if(!factoryWallpaper) return;

    const selectedWallpaper = {...factoryWallpaper, id: 'selected-pattern', access_hash: 'selected-pattern'};
    expect(isFactoryDefaultPatternWallpaper(selectedWallpaper)).toBe(false);
    expect(migrateFactoryDefaultWallpaperForSwift(selectedWallpaper, true, true)).toBe(selectedWallpaper);
    expect(migrateFactoryDefaultWallpaperForSwift(factoryWallpaper, false, true)).toBe(factoryWallpaper);
  });
});

describe('ugram shadow hide', () => {
  test('rejects unsafe or invalid patterns', () => {
    expect(compileShadowHide('')).toBeUndefined();
    expect(compileShadowHide('(.*).*(.*).*(.*).*')).toBeUndefined();
    expect(compileShadowHide('(')).toBeUndefined();
    expect(createShadowHideRule('hello')).toMatchObject({pattern: 'hello', enabled: true});
  });

  test('matches enabled rules only', () => {
    const rules = [
      {id: '1', pattern: 'secret', enabled: true},
      {id: '2', pattern: 'other', enabled: false}
    ];
    expect(matchesShadowHide(rules, 'a secret word')).toBe(true);
    expect(matchesShadowHide(rules, 'other text')).toBe(false);
  });

  test('imports only safe rules', () => {
    expect(importShadowHideRules(JSON.stringify([{pattern: 'ok', enabled: true}]))).toHaveLength(1);
    expect(() => importShadowHideRules('{}')).toThrow();
  });
});

describe('ugram message tools', () => {
  test('maps forward modes to MTProto flags', () => {
    expect(getForwardFlags('default')).toEqual({dropAuthor: false, dropCaptions: false});
    expect(getForwardFlags('hideSender')).toEqual({dropAuthor: true, dropCaptions: false});
    expect(getForwardFlags('dropCaptions')).toEqual({dropAuthor: true, dropCaptions: true});
  });
});

describe('ugram retention', () => {
  test('keeps records inside the window', () => {
    expect(isRecordExpired(Date.now(), 30)).toBe(false);
    expect(isRecordExpired(Date.now() - 31 * 86400000, 30)).toBe(true);
    expect(isRecordExpired(0, 0)).toBe(false);
  });
});
