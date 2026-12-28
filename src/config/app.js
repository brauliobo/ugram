/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
var _a;
import langPackLocalVersion from '@/langPackLocalVersion';
export const MAIN_DOMAINS = ['web.telegram.org', 'webk.telegram.org'];
export const APP_TITLE = 'Ugram';
const LOCALHOST_TITLE_RE = /^(?:ugram:\/\/.*|(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(?::\d+)?(?:\/.*)?)$/i;
const LEGACY_TELEGRAM_TITLE_RE = /^telegram(?:\s+web(?:\s+[akz])?)?$/i;
export function isLocalhostTitle(title) {
    if(typeof title !== 'string') {
        return true;
    }
    const trimmed = title.trim();
    if(!trimmed) {
        return true;
    }
    return LOCALHOST_TITLE_RE.test(trimmed);
}
export function sanitizeAppTitle(title, fallback = APP_TITLE) {
    if(isLocalhostTitle(title)) {
        return fallback;
    }
    const trimmed = title.trim();
    if(LEGACY_TELEGRAM_TITLE_RE.test(trimmed)) {
        return APP_TITLE;
    }
    return trimmed;
}
// Legacy factory wallpaper sentinel. Swift resolves this exact object to a quiet color-only
// wallpaper at render time; retaining the sentinel keeps older settings compatible elsewhere.
export const DEFAULT_BACKGROUND_SLUG = 'pattern';
export const CALM_DEFAULT_BACKGROUND_ID = 'ugram:calm-default';
export const CALM_DEFAULT_BACKGROUND_COLORS = {
    light: [0xf3f5f7, 0xeef1f4],
    dark: [0x162230, 0x101820]
};
export function isCalmDefaultWallpaper(wallPaper) {
    return (wallPaper === null || wallPaper === void 0 ? void 0 : wallPaper._) === 'wallPaperNoFile' && wallPaper.id === CALM_DEFAULT_BACKGROUND_ID;
}
export function isFactoryDefaultPatternWallpaper(wallPaper) {
    if (!wallPaper || wallPaper._ !== 'wallPaper')
        return false;
    return wallPaper.id === '' &&
        wallPaper.access_hash === '' &&
        wallPaper.slug === DEFAULT_BACKGROUND_SLUG &&
        wallPaper.pFlags.default === true &&
        wallPaper.pFlags.pattern === true &&
        wallPaper.document === undefined;
}
export function migrateFactoryDefaultWallpaperForSwift(wallPaper, isSwiftPresentation, isDarkTheme) {
    if (!isSwiftPresentation || isCalmDefaultWallpaper(wallPaper) || !isFactoryDefaultPatternWallpaper(wallPaper))
        return wallPaper;
    const [backgroundColor, secondBackgroundColor] = isDarkTheme ?
        CALM_DEFAULT_BACKGROUND_COLORS.dark :
        CALM_DEFAULT_BACKGROUND_COLORS.light;
    return {
        _: 'wallPaperNoFile',
        id: CALM_DEFAULT_BACKGROUND_ID,
        pFlags: isDarkTheme ? { dark: true } : {},
        settings: {
            _: 'wallPaperSettings',
            pFlags: {},
            intensity: 0,
            background_color: backgroundColor,
            second_background_color: secondBackgroundColor
        }
    };
}
const threads = Math.min(4, (_a = navigator.hardwareConcurrency) !== null && _a !== void 0 ? _a : 4);
const App = {
    name: APP_TITLE,
    id: +import.meta.env.VITE_API_ID,
    hash: import.meta.env.VITE_API_HASH,
    pushServerKey: import.meta.env.VITE_PUSH_SERVER_KEY,
    version: import.meta.env.VITE_VERSION,
    versionFull: import.meta.env.VITE_VERSION_FULL,
    build: +import.meta.env.VITE_BUILD,
    langPackVersion: +import.meta.env.VITE_LANG_PACK_VERSION,
    langPackLocalVersion: langPackLocalVersion,
    langPack: 'webk',
    langPackCode: 'en',
    domains: MAIN_DOMAINS,
    baseDcId: 2,
    isMainDomain: MAIN_DOMAINS.includes(location.hostname),
    suffix: 'K',
    threads,
    lottieWorkers: threads,
    cryptoWorkers: threads,
    interclientBroadcastChannel: 'tgweb'
};
if (App.isMainDomain) { // use Webogram credentials then
    App.id = 2496;
    App.hash = '8da85b0d5bfe62527e5b244c209159c3';
    App.pushServerKey = 'BHEbKOXt-GD8MCTTYiAYT3I5R4MB0epIE7Tbbymj1uR0xJRE_7m27eXTVAC_P19TeZnO9413lRz-0oZ87JRPKPM';
}
export default App;
