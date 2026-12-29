import userPreferences from '@lib/userPreferences';

export const THEME_HINT_KEY = 'ugram_theme_hint';
const THEME_HINT_NAMESPACE = 'themeHint';
const THEME_HINT_OPTIONS = Object.freeze({
  legacyKey: THEME_HINT_KEY,
  mirrorLegacyKey: true
});

export const THEME_HINT_PALETTES = Object.freeze({
  day: Object.freeze({
    backgroundColor: '#ffffff',
    surfaceColor: '#ffffff',
    primaryTextColor: '#000000',
    primaryTextColorRgb: '0, 0, 0',
    secondaryTextColor: '#707579',
    primaryColor: '#3390ec',
    primaryColorRgb: '51, 144, 236',
    borderColor: '#dfe1e5'
  }),
  night: Object.freeze({
    backgroundColor: '#181818',
    surfaceColor: '#212121',
    primaryTextColor: '#ffffff',
    primaryTextColorRgb: '255, 255, 255',
    secondaryTextColor: '#aaaaaa',
    primaryColor: '#8774e1',
    primaryColorRgb: '135, 116, 225',
    borderColor: '#2f2f2f'
  })
});

export function readThemeHint(options = {}) {
  return userPreferences.getNamespace(THEME_HINT_NAMESPACE, {
    ...THEME_HINT_OPTIONS,
    fallback: null,
    storage: options.storage
  });
}

export function patchThemeHint(patch, options = {}) {
  if(!patch || typeof patch !== 'object') {
    return null;
  }
  return userPreferences.patchNamespace(THEME_HINT_NAMESPACE, patch, {
    ...THEME_HINT_OPTIONS,
    storage: options.storage
  });
}

export function saveThemeHint({isNight, backgroundColor, surfaceColor}, options = {}) {
  const palette = THEME_HINT_PALETTES[isNight ? 'night' : 'day'];
  return patchThemeHint({
    isNight: Boolean(isNight),
    surfaceColor: surfaceColor || palette.surfaceColor,
    backgroundColor: backgroundColor || palette.backgroundColor
  }, options);
}

export function applyThemeHint({applyPalette = false} = {}) {
  try {
    const hint = readThemeHint();
    const isNight = hint && typeof hint.isNight === 'boolean' ?
      hint.isNight :
      Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const palette = THEME_HINT_PALETTES[isNight ? 'night' : 'day'];
    const bg = (hint && hint.backgroundColor) || palette.backgroundColor;
    const surface = (hint && hint.surfaceColor) || palette.surfaceColor;

    const root = document.documentElement;
    root.classList.toggle('night', Boolean(isNight));
    root.style.backgroundColor = bg;
    root.style.setProperty('--background-color', bg);
    root.style.setProperty('--surface-color', surface);

    if(applyPalette) {
      root.style.setProperty('--primary-text-color', palette.primaryTextColor);
      root.style.setProperty('--primary-text-color-rgb', palette.primaryTextColorRgb);
      root.style.setProperty('--secondary-text-color', palette.secondaryTextColor);
      root.style.setProperty('--primary-color', palette.primaryColor);
      root.style.setProperty('--primary-color-rgb', palette.primaryColorRgb);
      root.style.setProperty('--border-color', palette.borderColor);
    }

    const schemeMeta = document.querySelector('meta[name="color-scheme"]');
    if(schemeMeta) {
      schemeMeta.setAttribute('content', isNight ? 'dark' : 'light');
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if(themeMeta) {
      themeMeta.setAttribute('content', surface);
    }
  } catch(_err) {
    // Ignore DOM/storage access failures
  }
}
