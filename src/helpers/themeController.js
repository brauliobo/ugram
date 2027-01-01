import { blendWallpaperForTinted, presetThemeId, presetToThemeSettings } from '@config/themePresets';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { IS_APPLE_MOBILE } from '@environment/userAgent';
import {hostEvents, HOST_EVENTS} from '@/host';
import { changeColorAccent, ensureContrast, ensureContrastAgainstAll, getAccentColor, getAverageColor, getRgbColorFromTelegramColor, hexToRgb, hslaStringToHex, hslaStringToRgba, hslaToRgba, hsvToRgb, mixColors, pickContrastingTextColor, rgbaToHexa, rgbaToHsla, rgbToHsv, WCAG_AA_NORMAL } from '@helpers/color';
import { SETTINGS_INIT } from '@config/state';
import { MOUNT_CLASS_TO } from '@config/debug';
import customProperties from '@helpers/dom/customProperties';
import windowSize from '@helpers/windowSize';
import liteMode from '@helpers/liteMode';
import { useAppSettings } from '@stores/appSettings';
import { joinDeepPath } from '@helpers/object/setDeepProperty';
import { logger } from '@lib/logger';
import pause from '@helpers/schedulers/pause';
import { getTransition } from '@config/transitions';
import { dispatchHeavyAnimationEvent } from '@hooks/useHeavyAnimationCheck';
import { saveThemeHint } from '@helpers/themeHint';
import noop from '@helpers/noop';
import backend, {BACKEND_EVENTS} from '@backend';
import {BaseThemeKind} from '@backend/model';
// Hard cap for the theme-switch view transition: how long heavy rendering (videos/stickers/
// lottie) stays paused, and the deadline after which a stalled transition is force-finished so
// the app can't stay frozen. Comfortably above the normal cost (≤500ms bg wait + ~600ms reveal).
const THEME_TRANSITION_TIMEOUT = 2000;
const appColorMap = {
    // 'background-color': {},
    'primary-color': {
        rgb: true,
        light: true,
        lightFilled: true,
        dark: true,
        darkRgb: true
    },
    'message-out-primary-color': {
        lightFilled: true,
        rgb: true
    },
    'surface-color': {
        rgb: true
    },
    'danger-color': {
        rgb: true,
        light: true,
        dark: true
    },
    'primary-text-color': {
        rgb: true
    },
    'secondary-text-color': {
        light: true,
        lightFilled: true,
        rgb: true
    },
    'message-background-color': {
        light: true,
        lightFilled: true,
        dark: true,
        darkFilled: true
    },
    'message-out-background-color': {
        light: true,
        lightFilled: true,
        dark: true,
        darkFilled: true,
        rgb: true
    },
    'saved-color': {
        lightFilled: true
    },
    'green-color': {
        rgb: true
    },
    'background-color': {
        rgb: true
    },
    'body-background-color': {
        rgb: true
    },
    'border-color': {},
    'secondary-color': {},
    'link-color': {},
    'input-search-background-color': {}
};
// Target slightly above 4.50 for filled accent surfaces so white foreground text,
// inverted badges, and muted icons remain comfortably WCAG 2.1 AA compliant.
const FILLED_ACCENT_MIN_CONTRAST = 4.6;
export const colorMap = {
    day: {
        'primary-color': '#156dc7',
        'message-out-primary-color': '#2a7624',
        'message-background-color': '#ffffff',
        'surface-color': '#ffffff',
        'danger-color': '#cc292b',
        'primary-text-color': '#000000',
        'secondary-text-color': '#666b6f',
        'saved-color': '#156dc7',
        'green-color': '#2b7d26',
        // SCSS-side defaults migrated from base.scss :root
        'background-color': '#f4f4f5',
        'body-background-color': '#ffffff',
        'border-color': '#dfe1e5',
        'secondary-color': '#6b7075',
        'link-color': '#00488f',
        'input-search-background-color': '#ffffff'
    },
    night: {
        'primary-color': '#9180E5',
        'message-out-primary-color': '#9180E5',
        'message-background-color': '#212121',
        'surface-color': '#212121',
        'danger-color': '#ff595a',
        'primary-text-color': '#ffffff',
        'secondary-text-color': '#aaaaaa',
        'saved-color': '#9180E5',
        'green-color': '#5CC85E',
        // SCSS-side defaults migrated from base.scss .night
        'background-color': '#181818',
        'body-background-color': '#181818',
        'border-color': '#0f0f0f',
        'secondary-color': '#707579',
        'link-color': '#9180E5', // SCSS resolves to var(--primary-color)
        'input-search-background-color': '#181818'
    },
    tinted: {
        // base colors ported from Telegram-Android darkblue.attheme (Dark Blue / Tinted),
        // tuned to pass WCAG 2.1 AA (>= 4.5:1) on all tinted surfaces and badges.
        'primary-color': '#4d95ff',
        'message-out-primary-color': '#4d95ff',
        'message-background-color': '#232E3B',
        'surface-color': '#1D2733',
        'danger-color': '#ff6263',
        'primary-text-color': '#FFFFFF',
        'secondary-text-color': '#8b9aa8',
        'saved-color': '#4d95ff',
        'green-color': '#61D36B',
        // background / body-bg ← windowBackgroundGray, border ← divider (alpha-stripped),
        // input-search-bg ← chat_messagePanelBackground, link ← windowBackgroundWhiteLinkText
        'background-color': '#151E27',
        'body-background-color': '#151E27',
        'border-color': '#0F151B',
        'secondary-color': '#637382',
        'link-color': '#5EABE1',
        'input-search-background-color': '#212D3B'
    },
    light: {
        // base colors ported from Telegram-Android day.attheme (Android's "Day" / baseThemeDay),
        // tuned to pass WCAG 2.1 AA (>= 4.5:1) on white, #F4F4F5, and #F0F0F0 bubbles.
        'primary-color': '#1c6cc4',
        'message-out-primary-color': '#1c6cc4',
        'message-background-color': '#F0F0F0', // chat_inBubble — light gray (vs day's pure white)
        'surface-color': '#FFFFFF',
        'danger-color': '#CC292B',
        'primary-text-color': '#333333', // windowBackgroundWhiteBlackText
        'secondary-text-color': '#636569', // windowBackgroundWhiteGrayText
        'saved-color': '#1c6cc4',
        'green-color': '#037a25', // windowBackgroundWhiteGreenText2
        'background-color': '#F4F4F5',
        'body-background-color': '#FFFFFF',
        'border-color': '#DFE1E5',
        'secondary-color': '#6c7175',
        'link-color': '#156AB8', // windowBackgroundWhiteBlueText
        'input-search-background-color': '#FFFFFF'
    }
};
const themeNameToBaseThemeKind = {
    day: BaseThemeKind.CLASSIC,
    night: BaseThemeKind.NIGHT,
    light: BaseThemeKind.DAY,
    tinted: BaseThemeKind.TINTED
};
const themeNameToBaseTheme = {
    day: 'baseThemeClassic',
    night: 'baseThemeNight',
    light: 'baseThemeDay',
    tinted: 'baseThemeTinted'
};
const NIGHT_THEME_NAMES = new Set(['night', 'tinted']);
const log = logger('THEME');
export class ThemeController {
    constructor() {
        hostEvents.on(HOST_EVENTS.THEME_CHANGE, (coordinates) => {
            this.setTheme(typeof (coordinates) === 'object' ? coordinates : undefined);
        });
        hostEvents.on(HOST_EVENTS.THEME_CHANGED, () => {
            this.setWorkerThemeParams();
        });
        // Track the last variant the user explicitly picked on each "side" (dark vs light) so the
        // burger-menu Dark-Mode toggle can restore the user's last choice instead of always flipping
        // to the legacy night/day pair. Stored in `settings.lastThemeNames` for persistence; updated
        // here whenever `settings.theme` changes (radio in General Settings, switchTheme calls).
        const themeKey = joinDeepPath('settings', 'theme');
        backend.events.on(BACKEND_EVENTS.SETTINGS_UPDATED, ({ key, value }) => {
            if (key !== themeKey)
                return;
            const [, setAppSettings] = useAppSettings();
            if (value === 'night' || value === 'tinted') {
                setAppSettings('lastThemeNames', 'dark', value);
            }
            else if (value === 'day' || value === 'light') {
                setAppSettings('lastThemeNames', 'light', value);
            }
            // 'system' — don't update either side; burger-menu toggle still falls back to the
            // most recently picked dark/light variant from before.
        });
    }
    setWorkerThemeParams() {
        backend.account.setThemeParams(backend.model.payment.createDataJson(JSON.stringify(this.getThemeParamsForWebView())));
    }
    get themeColorElem() {
        if (this._themeColorElem !== undefined) {
            return this._themeColorElem;
        }
        return this._themeColorElem = document.head.querySelector('[name="theme-color"]') || null;
    }
    setThemeColor(color = this.themeColor) {
        var _a;
        if (!color) {
            const themeName = this.getResolvedThemeName();
            color = ((_a = colorMap[themeName]) === null || _a === void 0 ? void 0 : _a['surface-color']) || (this.isNight() ? '#212121' : '#ffffff');
        }
        const themeColorElem = this.themeColorElem;
        if (themeColorElem) {
            themeColorElem.setAttribute('content', color);
        }
    }
    setThemeListener() {
        try {
            const darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            const checkDarkMode = () => {
                // const theme = this.getTheme();
                this.systemTheme = darkModeMediaQuery.matches ? 'night' : 'day';
                // const newTheme = this.getTheme();
                if (backend.session.peekMyId()) {
                    hostEvents.emit(HOST_EVENTS.THEME_CHANGE);
                }
                else {
                    this.setTheme();
                }
            };
            if ('addEventListener' in darkModeMediaQuery) {
                darkModeMediaQuery.addEventListener('change', checkDarkMode);
            }
            else if ('addListener' in darkModeMediaQuery) {
                darkModeMediaQuery.addListener(checkDarkMode);
            }
            checkDarkMode();
        }
        catch (err) {
        }
    }
    applyHighlightingColor({ hsla, element = document.documentElement } = {}) {
        if (!hsla) {
            hsla = 'hsla(85.5319, 36.9171%, 40.402%, .4)';
            const theme = this.getTheme();
            const themeSettings = this.getThemeSettings(theme);
            if (themeSettings === null || themeSettings === void 0 ? void 0 : themeSettings.highlightingColor) {
                hsla = themeSettings.highlightingColor;
            }
        }
        const highlightingRgba = hslaStringToRgba(hsla);
        element.style.setProperty('--message-highlighting-color', hsla);
        element.style.setProperty('--message-highlighting-color-rgb', highlightingRgba.slice(0, 3).join(','));
        element.style.setProperty('--message-highlighting-alpha', '' + highlightingRgba[3] / 255);
        if (!IS_TOUCH_SUPPORTED && hsla) {
            this.themeColor = hslaStringToHex(hsla);
        }
    }
    _setTheme(silent) {
        const _log = log.bindPrefix('setTheme');
        _log(`set colors, silent=${silent}`);
        const isNight = this.isNight();
        const colorScheme = document.head.querySelector('[name="color-scheme"]');
        colorScheme === null || colorScheme === void 0 ? void 0 : colorScheme.setAttribute('content', isNight ? 'dark' : 'light');
        document.documentElement.classList.toggle('night', isNight);
        saveThemeHint({isNight});
        this.setThemeColor();
        const theme = this.getTheme();
        this.applyTheme(theme);
        let style = this.styleElement;
        if (!style) {
            style = this.styleElement = document.createElement('style');
            document.head.append(style);
        }
        const e = document.createElement('div');
        // Mirror the active theme into .night when current is already dark (night/tinted) so menus
        // that opt into `.night` match the active palette instead of the static 'night' base.
        this.applyTheme(isNight ? theme : this.getTheme('night'), e, true);
        style.textContent = `.night {${e.style.cssText}}`;
        this.applyHighlightingColor();
        !silent && hostEvents.emitLocal(HOST_EVENTS.THEME_CHANGED);
        _log('end');
    }
    setTheme(coordinates) {
        const _log = log.bindPrefix('setTheme');
        const fast = !('startViewTransition' in document) || !this.applied;
        const animationsAvailable = liteMode.isAvailable('animations');
        _log(`start, fast=${fast}, coordinates=${JSON.stringify(coordinates)}, animations=${animationsAvailable}`);
        if (fast) {
            const silent = !this.applied;
            const wasApplied = this.applied;
            this.applied = true;
            this._setTheme(silent);
            if (!wasApplied) {
                this.setWorkerThemeParams();
            }
            return;
        }
        if (!animationsAvailable) {
            coordinates = undefined;
        }
        const reverse = !this.isNight();
        if (coordinates) {
            document.documentElement.classList.add('no-view-transition');
            document.documentElement.classList.toggle('reverse', reverse);
            void document.documentElement.offsetLeft; // reflow
        }
        const transition = document.startViewTransition(async () => {
            _log('view transition started');
            this._setTheme();
            // `_setTheme` dispatched 'theme_changed', whose listeners re-render the chat wallpaper
            // asynchronously (image decode) and `instant`. Wait for that to land BEFORE the view
            // transition snapshots the new state, so the new wallpaper is captured and revealed
            // together with the new colors. Without this a slow wallpaper — notably a static image —
            // swaps in AFTER the circular reveal, visibly desynced. Capped so a slow/uncached image
            // can't freeze the whole theme switch (it just falls back to the old pop-in for that case).
            const bg = this.appChatBackground;
            if (bg)
                await Promise.race([bg.getReadyPromise(), pause(500)]);
        });
        // Pause heavy rendering (videos, stickers, lottie) while the reveal plays so it stays
        // smooth; the timeout guarantees rendering resumes even if the transition never settles.
        // `.catch(noop)` so a rejected `finished` (thrown callback) can't deadlock the heavy-anim
        // race before the timeout — it would otherwise leave rendering paused forever.
        dispatchHeavyAnimationEvent(transition.finished.catch(noop), THEME_TRANSITION_TIMEOUT);
        // Safety net for a hard freeze: the View Transitions API can occasionally get stuck (a
        // stalled update callback, an overlapping transition, a browser hiccup), leaving the page
        // locked on the frozen snapshot. Force-finish it after the same cap so the app always
        // recovers — `skipTransition()` is a no-op once the transition has already settled.
        const safetyTimeout = setTimeout(() => {
            var _a;
            _log('view transition safety timeout — forcing skip');
            (_a = transition.skipTransition) === null || _a === void 0 ? void 0 : _a.call(transition);
        }, THEME_TRANSITION_TIMEOUT);
        transition.updateCallbackDone?.catch(noop);
        transition.ready?.catch(noop);
        transition.finished.catch(noop).then(() => clearTimeout(safetyTimeout));
        if (!coordinates) {
            _log('view transition is not needed');
            return;
        }
        const { x, y } = coordinates;
        // Get the distance to the furthest corner
        const endRadius = Math.hypot(Math.max(x, windowSize.width - x), Math.max(y, windowSize.height - y));
        let clipAnimation;
        transition.ready.then(() => {
            _log('view transition ready');
            // Chromium's view-transition snapshots use backing-store pixels for clip-path geometry.
            // iOS WebKit keeps the pseudo-element in CSS pixels, so applying DPR there shifts both the
            // reveal origin and its final radius by 2-3x.
            const scale = IS_APPLE_MOBILE ? 1 : window.devicePixelRatio || 1;
            const clipX = x * scale;
            const clipY = y * scale;
            const { easing, duration, keyframes } = getTransition('standard', !reverse, [
                { clipPath: `circle(0 at ${clipX}px ${clipY}px)` },
                { clipPath: `circle(${endRadius * scale}px at ${clipX}px ${clipY}px)` }
            ]);
            clipAnimation = document.documentElement.animate(keyframes, {
                duration: duration * 2,
                easing,
                pseudoElement: `::view-transition-${reverse ? 'old' : 'new'}(root)`,
                fill: 'forwards' // * without this rule animation will flick at the end
            });
        }).catch(noop); // `ready` rejects when the transition is skipped (safety timeout / overlap / hidden tab)
        transition.finished.catch(noop).finally(() => {
            clipAnimation === null || clipAnimation === void 0 ? void 0 : clipAnimation.cancel();
            _log('view transition end');
            document.documentElement.classList.remove('no-view-transition', 'reverse');
        });
    }
    async switchTheme(name, coordinates) {
        var _a, _b;
        const [appSettings, setAppSettings] = useAppSettings();
        if (name === undefined) {
            // Burger-menu Dark-Mode toggle. Resolve to the user's last explicitly-picked variant on the
            // opposite side so e.g. tinted → classic instead of tinted → day, and back tinted again
            // instead of falling to night. Defensive: appSettings.lastThemeNames can be missing during
            // early bootstrap; fall back to the legacy night/day pair in that case.
            const last = appSettings.lastThemeNames;
            name = this.isNight() ?
                ((_a = last === null || last === void 0 ? void 0 : last.light) !== null && _a !== void 0 ? _a : 'day') :
                ((_b = last === null || last === void 0 ? void 0 : last.dark) !== null && _b !== void 0 ? _b : 'night');
        }
        await setAppSettings('theme', name);
        hostEvents.emit(HOST_EVENTS.THEME_CHANGE, coordinates);
    }
    isNight() {
        var _a;
        return this.isNightThemeName((_a = this.getTheme()) === null || _a === void 0 ? void 0 : _a.name);
    }
    isNightThemeName(name) {
        return NIGHT_THEME_NAMES.has(name);
    }
    getResolvedThemeName() {
        const [appSettings] = useAppSettings();
        const setting = appSettings.theme;
        return setting === 'system' ? this.systemTheme : setting;
    }
    getTheme(name = this.getResolvedThemeName()) {
        var _a, _b;
        const [appSettings] = useAppSettings();
        return (_a = (_b = appSettings === null || appSettings === void 0 ? void 0 : appSettings.themes) === null || _b === void 0 ? void 0 : _b.find((t) => t.name === name)) !== null && _a !== void 0 ? _a : SETTINGS_INIT.themes.find((t) => t.name === name);
    }
    getThemeName(theme) {
        const appTheme = theme;
        if ((appTheme === null || appTheme === void 0 ? void 0 : appTheme.name) && appTheme.name !== 'system')
            return appTheme.name;
        return this.getResolvedThemeName();
    }
    getBaseThemeKindForName(name) {
        var _a;
        return (_a = themeNameToBaseThemeKind[name]) !== null && _a !== void 0 ? _a : (this.isNightThemeName(name) ? BaseThemeKind.NIGHT : BaseThemeKind.CLASSIC);
    }
    getBaseThemeForName(name) {
        var _a;
        return (_a = themeNameToBaseTheme[name]) !== null && _a !== void 0 ? _a : (this.isNightThemeName(name) ? 'baseThemeNight' : 'baseThemeClassic');
    }
    // theme applier
    bindColorApplier(options, 
    // Effective surface for this theme apply pass. When themeName === 'tinted', `applyTheme`
    // pre-computes the iOS-derived surface and forwards it here so every light-filled-* mix uses
    // the same surface that --surface-color ends up with — otherwise mixColor falls back to the
    // *static* `colorMap[name]['surface-color']` and produces visibly off shades for things like
    // --light-filled-secondary-text-color, where the iOS-derived surface differs from the baseline.
    defaultMixColor) {
        var _a;
        const appliedColors = new Set();
        const fallbackName = (_a = options.themeName) !== null && _a !== void 0 ? _a : (options.isNight ? 'night' : 'day');
        return {
            applyAppColor: (_options) => {
                appliedColors.add(_options.name);
                return this.applyAppColor(Object.assign(Object.assign({ mixColor: defaultMixColor }, _options), options));
            },
            finalize: () => {
                for (const name in appColorMap) {
                    if (!appliedColors.has(name)) {
                        const fallbackHex = colorMap[fallbackName][name];
                        if (!fallbackHex)
                            continue;
                        this.applyAppColor(Object.assign({ name: name, hex: fallbackHex, mixColor: defaultMixColor }, options));
                    }
                }
            }
        };
    }
    ;
    applyAppColor({ name, hex, element, lightenAlpha = 0.08, darkenAlpha = lightenAlpha, mixColor, isNight = this.isNight(), themeName, saveToCache }) {
        const appColor = appColorMap[name];
        const rgb = hexToRgb(hex);
        const hsla = rgbaToHsla(...rgb);
        const resolvedName = themeName !== null && themeName !== void 0 ? themeName : (isNight ? 'night' : 'day');
        mixColor !== null && mixColor !== void 0 ? mixColor : (mixColor = hexToRgb(colorMap[resolvedName]['surface-color']));
        const lightenedRgb = mixColors(rgb, mixColor, lightenAlpha);
        const darkenedHsla = Object.assign(Object.assign({}, hsla), { l: Math.max(0, hsla.l - darkenAlpha * 100) });
        const properties = [
            [name, hex],
            appColor.rgb && [name + '-rgb', rgb.join(',')],
            appColor.light && ['light-' + name, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${lightenAlpha})`],
            appColor.lightFilled && ['light-filled-' + name, rgbaToHexa(lightenedRgb)],
            appColor.dark && ['dark-' + name, `hsl(${darkenedHsla.h}, ${darkenedHsla.s}%, ${darkenedHsla.l}%)`]
            // appColor.darkFilled && ['dark-' + name, `hsl(${darkenedHsla.h}, ${darkenedHsla.s}%, ${darkenedHsla.l}%)`]
        ];
        if(name === 'primary-color') {
            // 1. Adaptive ink for any element painting raw `var(--primary-color)` as a background.
            const onPrimary = pickContrastingTextColor(hex);
            const isOnPrimaryLight = onPrimary === '#ffffff';
            // 2. Hue-preserving filled surface guaranteed >= 4.6:1 with `#ffffff` text for active
            //    chat rows, primary CTA buttons, and filled badges (eliminates neon glare and low
            //    contrast in dark themes when the accent is bright green/yellow/cyan/pastel).
            const activeBgHex = ensureContrast(hex, '#ffffff', FILLED_ACCENT_MIN_CONTRAST, {prefer: 'darker'});
            const activeBgRgb = hexToRgb(activeBgHex);
            const activeBgHsla = rgbaToHsla(...activeBgRgb);
            const darkActiveBgHex = rgbaToHexa(hslaToRgba(activeBgHsla.h, activeBgHsla.s, Math.max(0, activeBgHsla.l - 6), 1).slice(0, 3));
            properties.push(
                ['on-primary-color', onPrimary],
                ['on-primary-muted-color', isOnPrimaryLight ? 'rgba(255, 255, 255, .86)' : 'rgba(17, 17, 17, .82)'],
                ['on-primary-subtle-bg', isOnPrimaryLight ? 'rgba(0, 0, 0, .22)' : 'rgba(0, 0, 0, .12)'],
                ['primary-active-bg', activeBgHex],
                ['primary-active-bg-rgb', activeBgRgb.join(',')],
                ['dark-primary-active-bg', darkActiveBgHex],
                ['on-primary-active-color', '#ffffff'],
                ['on-primary-active-muted-color', 'rgba(255, 255, 255, .86)'],
                ['on-primary-active-subtle-bg', 'rgba(0, 0, 0, .22)']
            );
        } else if(name === 'danger-color') {
            const dangerActiveBgHex = ensureContrast(hex, '#ffffff', FILLED_ACCENT_MIN_CONTRAST, {prefer: 'darker'});
            properties.push(
                ['danger-active-bg', dangerActiveBgHex],
                ['on-danger-color', pickContrastingTextColor(hex)]
            );
        }
        saveToCache !== null && saveToCache !== void 0 ? saveToCache : (saveToCache = element === document.documentElement);
        properties.filter(Boolean).forEach(([name, value]) => {
            element.style.setProperty('--' + name, value);
            if (saveToCache) {
                customProperties.setPropertyCache(name, value, isNight);
            }
        });
    }
    // Apply one of the iOS-style accent presets (see src/config/themePresets.ts).
    // Builds a synthetic Theme that wraps the preset for the current base, then routes
    // through applyNewTheme so the multi-base settings array, tinted blending, and
    // background-document download all reuse the cloud-theme codepath.
    applyAccentPreset(preset) {
        var _a;
        const currentTheme = this.getTheme();
        const baseTheme = this.getBaseThemeForName(currentTheme.name);
        const settings = presetToThemeSettings(preset, baseTheme);
        // iOS dayColorPresets have `wallpaper: nil` — those presets only swap accent + bubbles
        // and keep the current wallpaper. Mirror that here: setBackgroundDocument requires a
        // WallPaper, so fall back to the current AppTheme's wallpaper when the preset omits one.
        if (!settings.wallpaper) {
            settings.wallpaper = (_a = this.getThemeSettings(currentTheme)) === null || _a === void 0 ? void 0 : _a.wallpaper;
        }
        const synthetic = backend.model.wallpaper.createSyntheticTheme({
            id: presetThemeId(preset),
            settings: [settings]
        });
        return this.applyNewTheme(synthetic);
    }
    // Reset the active AppTheme to its factory defaults (the entry from SETTINGS_INIT).
    // Used as the "no preset" choice in the accent picker — gets the user back to the
    // bundled day/night/light/tinted look without nuking unrelated state.
    resetActiveTheme() {
        const currentTheme = this.getTheme();
        const defaultTheme = SETTINGS_INIT.themes.find((t) => t.name === currentTheme.name);
        if (!defaultTheme)
            return Promise.resolve();
        return this.applyNewTheme(Object.assign(Object.assign({}, defaultTheme), { settings: defaultTheme.settings }));
    }
    async applyNewTheme(theme) {
        var _a, _b;
        const currentTheme = this.getTheme();
        const themeName = currentTheme.name;
        const isNight = this.isNightThemeName(themeName);
        const baseThemeKind = this.getBaseThemeKindForName(themeName);
        const [appSettings] = useAppSettings();
        const themes = appSettings.themes.slice();
        const wpModel = backend.model.wallpaper;
        const fallbackBaseKind = isNight ? BaseThemeKind.NIGHT : BaseThemeKind.CLASSIC;
        const themeSettings = (_a = theme.settings.find((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === baseThemeKind)) !== null && _a !== void 0 ? _a : theme.settings.find((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === fallbackBaseKind);
        // Wallpaper handling on tinted (Dark Blue):
        // - Curated sources (factory reset DEFAULT_THEME, accent-color picker presets) ship pre-dark
        //   gradients designed for the tinted palette — pass through verbatim.
        // - Any other source (cloud themes picked from the carousel, in particular) is blended with
        //   the default tinted gradient + accent hint so the chat reads as Dark Blue regardless of the
        //   cloud theme's wallpaper colors. Even cloud themes that ship a baseThemeTinted entry get
        //   blended — Telegram's official tinted entries are still designed for native pattern
        //   rendering, which tweb's overlay-render branch doesn't dim aggressively enough.
        //   Strictly not iOS data behavior (iOS uses `forcedWallpaper` verbatim and relies on
        //   MotionBackgroundDrawable to darken), but matches the perceived iOS visual on tweb.
        // Curated sources are recognised by their synthetic id: empty (factory reset) or 'preset:*'
        // (accent preset). Server cloud themes carry numeric/hash ids.
        const themeId = String((_b = theme.id) !== null && _b !== void 0 ? _b : '');
        const isCurated = themeId === '' || themeId.startsWith('preset:');
        const ts = wpModel.themeSettings(themeSettings);
        let effectiveWallpaper = themeSettings.wallpaper;
        if (themeName === 'tinted' && !isCurated && effectiveWallpaper) {
            effectiveWallpaper = blendWallpaperForTinted(effectiveWallpaper, ts.accentColor);
        }
        // Preserve every base entry from the cloud theme (mirrors iOS' `[TelegramThemeSettings]`).
        // Only the entry matching the current base gets the (optionally tinted-blended) wallpaper.
        // The matching entry is the same object that setBackgroundDocument will mutate to fill in
        // `highlightingColor` once the wallpaper's average color is computed.
        const targetBaseKind = wpModel.baseThemeKind(ts.baseTheme);
        const newSettings = theme.settings.map((s) => (Object.assign(Object.assign({}, s), { wallpaper: wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === targetBaseKind ? effectiveWallpaper : s.wallpaper, highlightingColor: '' })));
        const targetSettings = newSettings.find((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === targetBaseKind);
        const newAppTheme = Object.assign(Object.assign({}, theme), { name: themeName, settings: newSettings });
        await this.AppBackgroundTab.setBackgroundDocument(effectiveWallpaper, targetSettings);
        let idx = themes.indexOf(currentTheme);
        if (idx < 0)
            idx = themes.findIndex((t) => t.name === themeName);
        if (idx < 0) {
            themes.push(newAppTheme);
        }
        else {
            themes[idx] = newAppTheme;
        }
        const [, setAppSettings] = useAppSettings();
        await setAppSettings('themes', themes);
        // Don't dispatch 'theme_change' here. setBackgroundDocument's onReady chain already invokes
        // appImManager.applyCurrentTheme(), which calls themeController.setTheme() — the very thing
        // the 'theme_change' listener would re-trigger. Re-dispatching ran setTheme() (and therefore
        // a full view-transition snapshot) twice per accent-preset / cloud-theme apply, which on tweb
        // surfaced as a multi-second hang on click. The post-event 'theme_changed' is fired inside
        // _setTheme() so all subscribers (worker theme params, tab pickers, etc.) still get notified.
    }
    isNightTheme(theme) {
        return this.isNightThemeName(this.getThemeName(theme));
    }
    getThemeSettings(theme, isNight) {
        var _a;
        if (!(theme === null || theme === void 0 ? void 0 : theme.settings))
            return undefined;
        // Legacy state may have stored a single ThemeSettings object instead of an array;
        // pass it through unchanged so reads keep working until the next save migrates it.
        if (!Array.isArray(theme.settings))
            return theme.settings;
        const themeName = this.getThemeName(theme);
        const baseThemeKind = this.getBaseThemeKindForName(themeName);
        const wpModel = backend.model.wallpaper;
        const fallbackBaseKind = (isNight !== null && isNight !== void 0 ? isNight : this.isNightThemeName(themeName)) ? BaseThemeKind.NIGHT : BaseThemeKind.CLASSIC;
        return (_a = theme.settings.find((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === baseThemeKind)) !== null && _a !== void 0 ? _a : theme.settings.find((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === fallbackBaseKind);
    }
    // Persist a wallpaper pick (Chat Wallpaper tab grid click / upload) onto the *current*
    // AppTheme's matching base-theme settings entry. Must go through the appSettings store
    // setter: the object returned by getThemeSettings() is a readonly Solid store node, so a
    // direct `themeSettings.wallpaper = ...` assignment is silently dropped ("Cannot mutate a
    // Store directly") — which is why tab picks weren't applying. Mirrors applyNewTheme's
    // persistence (slice themes, rebuild the entry as plain objects, setAppSettings('themes')).
    // Updates the store synchronously, so a getThemeSettings() read right after sees the pick.
    setWallpaperForCurrentTheme(wallpaper, highlightingColor) {
        const theme = this.getTheme();
        const [appSettings, setAppSettings] = useAppSettings();
        const themes = appSettings.themes.slice();
        let idx = themes.indexOf(theme);
        if (idx < 0)
            idx = themes.findIndex((t) => t.name === theme.name);
        if (idx < 0)
            return Promise.resolve();
        const t = themes[idx];
        let settings;
        if (Array.isArray(t.settings)) {
            const themeName = this.getThemeName(t);
            const baseThemeKind = this.getBaseThemeKindForName(themeName);
            const wpModel = backend.model.wallpaper;
            let sIdx = t.settings.findIndex((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === baseThemeKind);
            if (sIdx < 0)
                sIdx = t.settings.findIndex((s) => wpModel.baseThemeKind(wpModel.themeSettings(s)?.baseTheme) === (this.isNightThemeName(themeName) ? BaseThemeKind.NIGHT : BaseThemeKind.CLASSIC));
            if (sIdx < 0)
                sIdx = 0;
            settings = t.settings.map((s, i) => i === sIdx ? Object.assign(Object.assign({}, s), { wallpaper, highlightingColor }) : s);
        }
        else {
            // Legacy single-object settings: keep the single-object shape (getThemeSettings reads it
            // directly via `as any` — line ~656 — and would mismatch if migrated to an array).
            settings = Object.assign(Object.assign({}, t.settings), { wallpaper, highlightingColor });
        }
        themes[idx] = Object.assign(Object.assign({}, t), { settings });
        return setAppSettings('themes', themes);
    }
    applyTheme(theme, element = document.documentElement, saveToCache) {
        var _a;
        const themeName = this.getThemeName(theme);
        const isNight = this.isNightThemeName(themeName);
        const themeSettings = this.getThemeSettings(theme, isNight);
        const ts = backend.model.wallpaper.themeSettings(themeSettings);
        const baseColors = colorMap[themeName] || colorMap[isNight ? 'night' : 'day'];
        let hsvTemp1 = rgbToHsv(...hexToRgb(baseColors['primary-color'])); // primary base
        let hsvTemp2 = rgbToHsv(...getRgbColorFromTelegramColor(ts.accentColor)); // new primary
        // For 'tinted' (Dark Blue / iOS nightAccent) the surface palette is *fully* derived from the
        // accent via iOS `UIColor.withMultiplied(hue:, saturation:, brightness:)` — see
        // submodules/TelegramPresentationData/Sources/DefaultDarkTintedPresentationTheme.swift, lines
        // 94–114 (customizeDefaultDarkTintedPresentationTheme). Each multiplier is reproduced verbatim.
        // Computed up front because the resulting surface is also used as the `defaultMixColor` for
        // every light-filled-* mix below (so e.g. --light-filled-secondary-text-color blends against
        // the iOS-derived navy, not the static colorMap entry).
        let tintedSurfaceRgb;
        let tintedAccentRgb;
        let mainBackgroundColor;
        let additionalBackgroundColor;
        let inputBackgroundColor;
        let mainSeparatorColor;
        let mainSecondaryColor;
        let mainSecondaryTextColor;
        if (themeName === 'tinted') {
            // iOS reassigns the accent before deriving surfaces (line 94-96):
            //   let hsb = initialAccentColor.hsb
            //   accentColor = UIColor(hue: hsb.0, saturation: hsb.1, brightness: max(hsb.2, 0.18))
            // i.e. the *raw* user-picked accent with its brightness clamped to ≥0.18 so very dark
            // accents don't collapse the whole palette to black. We don't pipe through tweb's
            // `changeColorAccent` here — that's a tweb-only adapter for the global --primary-color and
            // would leave surfaces drifting away from the iOS-derived values.
            const rawAccentRgb = getRgbColorFromTelegramColor(ts.accentColor);
            const accHsv = rgbToHsv(...rawAccentRgb);
            const clampedV = Math.max(accHsv[2], 0.18);
            tintedAccentRgb = hsvToRgb(accHsv[0], accHsv[1], clampedV);
            const withMul = (h, s, b) => rgbaToHexa(hsvToRgb((accHsv[0] * h) % 360, Math.min(1, accHsv[1] * s), Math.min(1, clampedV * b)));
            mainBackgroundColor = withMul(1.024, 0.585, 0.25);
            additionalBackgroundColor = withMul(1.024, 0.573, 0.18);
            inputBackgroundColor = withMul(1.02, 0.609, 0.15);
            mainSeparatorColor = withMul(1.033, 0.426, 0.34);
            mainSecondaryColor = withMul(1.019, 0.109, 0.59);
            mainSecondaryTextColor = withMul(0.956, 0.17, 1.0);
            tintedSurfaceRgb = hexToRgb(mainBackgroundColor);
        }
        // For tinted use the iOS-style accent (raw, brightness-clamped) as the starting accent;
        // for other themes run changeColorAccent with the actual dark-mode flag (`isNight`).
        const newAccentRgb = tintedAccentRgb !== null && tintedAccentRgb !== void 0 ? tintedAccentRgb : changeColorAccent(hsvTemp1, hsvTemp2, hexToRgb(baseColors['primary-color']), isNight);
        const rawAccentHex = rgbaToHexa(newAccentRgb);
        const effectiveSurfaceHex = themeName === 'tinted' ? mainBackgroundColor : baseColors['surface-color'];
        const effectiveBackgroundHex = themeName === 'tinted' ? additionalBackgroundColor : baseColors['background-color'];
        const effectiveMessageBgHex = themeName === 'tinted' ? mainBackgroundColor : baseColors['message-background-color'];
        const surfaceBackgrounds = [effectiveSurfaceHex, effectiveBackgroundHex, effectiveMessageBgHex];
        const textPrefer = isNight ? 'lighter' : 'darker';
        // Enforce WCAG 2.1 AA (>= 4.5:1) for all semantic foreground tokens against every
        // surface/background in this theme variant (including dynamically derived tinted surfaces).
        const newAccentHex = ensureContrastAgainstAll(rawAccentHex, surfaceBackgrounds, WCAG_AA_NORMAL, {prefer: textPrefer});
        const validatedSecondaryTextHex = ensureContrastAgainstAll(
            themeName === 'tinted' ? mainSecondaryTextColor : baseColors['secondary-text-color'],
            surfaceBackgrounds,
            WCAG_AA_NORMAL,
            {prefer: textPrefer}
        );
        const validatedLinkHex = ensureContrastAgainstAll(
            themeName === 'night' ? newAccentHex : baseColors['link-color'],
            surfaceBackgrounds,
            WCAG_AA_NORMAL,
            {prefer: textPrefer}
        );
        const validatedDangerHex = ensureContrastAgainstAll(baseColors['danger-color'], surfaceBackgrounds, WCAG_AA_NORMAL, {prefer: textPrefer});
        const validatedGreenHex = ensureContrastAgainstAll(baseColors['green-color'], surfaceBackgrounds, WCAG_AA_NORMAL, {prefer: textPrefer});
        const validatedSecondaryColorHex = ensureContrast(
            themeName === 'tinted' ? mainSecondaryColor : baseColors['secondary-color'],
            '#ffffff',
            WCAG_AA_NORMAL,
            {prefer: 'darker'}
        );
        // Default mixColor for every light-filled-* in this pass. For tinted use the iOS-derived
        // surface so panels, secondary text, primary buttons all share a consistent fill.
        const defaultMixColor = tintedSurfaceRgb;
        const { applyAppColor, finalize } = this.bindColorApplier({ element, isNight, themeName, saveToCache }, defaultMixColor);
        applyAppColor({
            name: 'primary-color',
            hex: newAccentHex,
            darkenAlpha: 0.04
        });
        applyAppColor({
            name: 'saved-color',
            hex: newAccentHex,
            lightenAlpha: 0.64,
            mixColor: [255, 255, 255]
        });
        applyAppColor({ name: 'secondary-text-color', hex: validatedSecondaryTextHex });
        applyAppColor({ name: 'secondary-color', hex: validatedSecondaryColorHex });
        applyAppColor({ name: 'link-color', hex: validatedLinkHex });
        applyAppColor({ name: 'danger-color', hex: validatedDangerHex });
        applyAppColor({ name: 'green-color', hex: validatedGreenHex });
        if (themeName === 'tinted') {
            // iOS → tweb CSS var mapping. mainBackgroundColor is the chat-list/settings panel surface;
            // additionalBackgroundColor is the page/list backdrop; inputBackgroundColor is the search
            // input chrome. mainBackgroundColor doubles for the incoming-bubble fill (matches iOS
            // chat.message.incoming.bubble.fill which uses the same derived background color).
            applyAppColor({ name: 'surface-color', hex: mainBackgroundColor });
            applyAppColor({ name: 'background-color', hex: additionalBackgroundColor });
            applyAppColor({ name: 'body-background-color', hex: additionalBackgroundColor });
            applyAppColor({ name: 'message-background-color', hex: mainBackgroundColor });
            applyAppColor({ name: 'input-search-background-color', hex: inputBackgroundColor });
            applyAppColor({ name: 'border-color', hex: mainSeparatorColor });
        }
        const messageColors = ts.messageColors;
        if (!messageColors.length) {
            finalize();
            return;
        }
        const messageLightenAlpha = isNight ? 1 : 0.12;
        const baseMessageColor = hexToRgb(baseColors['message-out-primary-color']);
        hsvTemp1 = rgbToHsv(...baseMessageColor);
        // Use the iOS-derived surface for tinted so message-out-background-color and downstream
        // computations sit on the same surface as the chat panels.
        const surfaceForMessage = tintedSurfaceRgb !== null && tintedSurfaceRgb !== void 0 ? tintedSurfaceRgb : hexToRgb(baseColors['surface-color']);
        const baseMessageOutBackgroundColor = mixColors(baseMessageColor, surfaceForMessage, messageLightenAlpha);
        const firstColor = getRgbColorFromTelegramColor(messageColors[0]);
        let myMessagesAccent = firstColor;
        if (messageColors.length > 1) {
            // const w = getAccentColor(hsvTemp1, baseMessageOutBackgroundColor, myMessagesAccent);
            messageColors.slice(1).forEach((nextColor) => {
                myMessagesAccent = getAverageColor(myMessagesAccent, getRgbColorFromTelegramColor(nextColor));
            });
            myMessagesAccent = getAccentColor(hsvTemp1, baseMessageOutBackgroundColor, myMessagesAccent);
            // console.log('www', rgbaToHexa(w), rgbaToHexa(myMessagesAccent));
        }
        const o = myMessagesAccent;
        hsvTemp2 = rgbToHsv(...o);
        // const c = changeColorAccent(
        //   hsvTemp1,
        //   hsvTemp2,
        //   baseMessageOutBackgroundColor
        // );
        // console.log(o, c, rgbaToHexa(o), rgbaToHexa(c));
        const accentColor2 = ts.outboxAccentColor !== undefined && rgbToHsv(...getRgbColorFromTelegramColor(ts.outboxAccentColor));
        let newMessageOutBackgroundColor = mixColors(myMessagesAccent, surfaceForMessage, messageLightenAlpha);
        if (!isNight /*  || true */) {
            const messageOutBackgroundColorHsl = rgbaToHsla(...newMessageOutBackgroundColor);
            messageOutBackgroundColorHsl.s = Math.min(messageOutBackgroundColorHsl.s + (isNight ? 8 : 63), 100);
            newMessageOutBackgroundColor = hslaToRgba(messageOutBackgroundColorHsl.h, messageOutBackgroundColorHsl.s, messageOutBackgroundColorHsl.l, messageOutBackgroundColorHsl.a).slice(0, 3);
        }
        const rawMessageOutBgHex = rgbaToHexa(newMessageOutBackgroundColor);
        const validatedMessageOutBgHex = isNight ?
            ensureContrast(rawMessageOutBgHex, '#ffffff', WCAG_AA_NORMAL, {prefer: 'darker'}) :
            ensureContrast(rawMessageOutBgHex, baseColors['primary-text-color'], WCAG_AA_NORMAL, {prefer: 'lighter'});
        const validatedMessageOutBgRgb = hexToRgb(validatedMessageOutBgHex);
        const rawMessageOutPrimaryHex = isNight ? '#ffffff' : rgbaToHexa(accentColor2 ? hsvToRgb(...accentColor2) : myMessagesAccent);
        const validatedMessageOutPrimaryHex = isNight ?
            '#ffffff' :
            ensureContrast(rawMessageOutPrimaryHex, validatedMessageOutBgHex, WCAG_AA_NORMAL, {prefer: 'darker'});
        applyAppColor({
            name: 'message-out-background-color',
            hex: validatedMessageOutBgHex,
            lightenAlpha: messageLightenAlpha
        });
        applyAppColor({
            name: 'message-out-primary-color',
            hex: validatedMessageOutPrimaryHex,
            mixColor: validatedMessageOutBgRgb
        });
        // if(accentColor2) {
        //   console.log(rgbaToHexa(myMessagesAccent), rgbaToHexa(hsvToRgb(...accentColor2)));
        // }
        finalize();
    }
    getThemeParamsForWebView() {
        const themePropertiesMap = {
            bg_color: 'surface-color',
            button_color: 'primary-active-bg',
            button_text_color: 'on-primary-active-color',
            hint_color: 'secondary-text-color',
            link_color: 'link-color',
            secondary_bg_color: 'background-color',
            text_color: 'primary-text-color',
            header_bg_color: 'surface-color',
            accent_text_color: 'primary-color',
            section_bg_color: 'surface-color',
            section_header_text_color: 'primary-color',
            subtitle_text_color: 'secondary-text-color',
            destructive_text_color: 'danger-color'
        };
        const themeParams = {};
        for (const key in themePropertiesMap) {
            const value = themePropertiesMap[key];
            themeParams[key] = value[0] === '#' ? value : customProperties.getProperty(value);
        }
        return themeParams;
    }
}
const themeController = new ThemeController();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.themeController = themeController);
export default themeController;
