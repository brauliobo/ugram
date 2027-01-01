import {ScrollableX} from '@components/scrollable';
import {AppBackgroundTab} from '@components/vueTabs/chatBackgroundModel';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import {IS_SAFARI} from '@environment/userAgent';
import {DEFAULT_THEME} from '@config/state';
import rootScope from '@lib/rootScope';
import themeController from '@helpers/themeController';
import liteMode from '@helpers/liteMode';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import {getThemePreview, getThemeWallpaperPreviews} from '@/vue/chat/chatThemesPickerModel';
import backend from '@backend';
import {BaseThemeKind} from '@backend/model';
export function createChatThemesPickerController(options) {
    const middlewareHelper = getMiddleware();
    const middleware = middlewareHelper.get();
    const themesMap = new Map();
    const wallpaperDisposers = [];
    const animationTimeouts = new Set();
    const listenerSetter = new ListenerSetter();
    let scrollable;
    let host;
    let selectedId = options.selectedId;
    let baseTheme = options.baseTheme;
    let lastOnFrameNo;
    let mounted = false;
    let disposed = false;
    const getBaseTheme = () => baseTheme !== null && baseTheme !== void 0 ? baseTheme : themeController.getBaseThemeKindForName(themeController.getTheme().name);
    const applyThemeOnItem = (item) => {
        var _a;
        const base = getBaseTheme();
        const isNight = base === BaseThemeKind.NIGHT || base === BaseThemeKind.TINTED;
        const {virtualTheme} = getThemePreview(item.theme, base);
        themeController.applyTheme(virtualTheme, item.container);
        const previous = item.container.querySelector('.background-item');
        previous === null || previous === void 0 ? void 0 : previous.remove();
        const wallPaperContainer = (_a = item.wallPaperContainers[base]) !== null && _a !== void 0 ? _a : item.wallPaperContainers[isNight ? BaseThemeKind.NIGHT : BaseThemeKind.CLASSIC];
        if(wallPaperContainer) {
            item.container.prepend(wallPaperContainer);
        }
    };
    const updateActiveSelection = () => {
        var _a;
        if(!scrollable)
            return;
        (_a = scrollable.container.querySelector('.active')) === null || _a === void 0 ? void 0 : _a.classList.remove('active');
        themesMap.forEach((item) => {
            var _a;
            if(String((_a = item.theme.id) !== null && _a !== void 0 ? _a : '') === selectedId) {
                item.container.classList.add('active');
            }
        });
    };
    const recenterActiveSelection = () => {
        if(!scrollable || !options.recenterOnBaseChange)
            return;
        const active = scrollable.container.querySelector('.active');
        if(active)
            scrollable.scrollIntoViewNew({element: active, position: 'center', axis: 'x'});
    };
    const animateSelection = (item) => {
        lastOnFrameNo === null || lastOnFrameNo === void 0 ? void 0 : lastOnFrameNo(-1);
        if(!item.player || !liteMode.isAvailable('animations'))
            return;
        if(IS_SAFARI) {
            if(item.player.paused)
                item.player.restart();
            return;
        }
        if(item.player.paused)
            item.player.stop(true);
        const playerEl = Array.isArray(item.player.el) ? item.player.el[0] : item.player.el;
        if(!playerEl?.style)
            return;
        playerEl.style.transform = 'scale(1.25)';
        let resetTimer;
        const onFrameNo = lastOnFrameNo = (frameNo) => {
            if(item.player.maxFrame === frameNo || frameNo === -1) {
                if(resetTimer !== undefined) {
                    window.clearTimeout(resetTimer);
                    animationTimeouts.delete(resetTimer);
                    resetTimer = undefined;
                }
                playerEl.style.transform = '';
                item.player.removeEventListener('enterFrame', onFrameNo);
                if(lastOnFrameNo === onFrameNo)
                    lastOnFrameNo = undefined;
            }
        };
        resetTimer = window.setTimeout(() => {
            animationTimeouts.delete(resetTimer);
            onFrameNo(-1);
        }, 1600);
        animationTimeouts.add(resetTimer);
        const timeout = window.setTimeout(() => {
            animationTimeouts.delete(timeout);
            if(disposed || lastOnFrameNo !== onFrameNo)
                return;
            item.player.play();
            item.player.addEventListener('enterFrame', onFrameNo);
        }, 250);
        animationTimeouts.add(timeout);
    };
    const buildThemes = async(themes) => {
        if(!scrollable || disposed)
            return;
        const defaultThemes = themes.filter((theme) => backend.model.wallpaper.isDefaultTheme(theme));
        defaultThemes.unshift(DEFAULT_THEME);
        const containers = await Promise.all(defaultThemes.map(async(theme) => {
            var _a;
            const container = document.createElement('div');
            const item = {container, theme, wallPaperContainers: {}};
            const results = getThemeWallpaperPreviews(theme).map(({baseTheme: previewBaseTheme, wallpaper}) => {
                const result = AppBackgroundTab.addWallPaper(wallpaper, undefined, previewBaseTheme);
                if(!result)
                    return undefined;
                item.wallPaperContainers[previewBaseTheme] = result.container;
                wallpaperDisposers.push(result.dispose);
                return result;
            }).filter(Boolean);
            themesMap.set(container, item);
            applyThemeOnItem(item);
            if(String((_a = theme.id) !== null && _a !== void 0 ? _a : '') === selectedId) {
                container.classList.add('active');
            }
            const loadPromises = [];
            let emoticonContainer;
            if(theme.emoticon) {
                emoticonContainer = document.createElement('div');
                emoticonContainer.classList.add('theme-emoticon');
                const size = 28 * 1.75;
                wrapStickerEmoji({
                    div: emoticonContainer,
                    width: size,
                    height: size,
                    emoji: theme.emoticon,
                    loadPromises,
                    middleware,
                    play: false,
                    group: 'none'
                }).then(({render}) => render).then((player) => {
                    item.player = player;
                }, (error) => {
                    if(!disposed && middleware() && error?.message !== 'no sticker') {
                        throw error;
                    }
                });
            }
            const bubble = document.createElement('div');
            bubble.classList.add('theme-bubble');
            const bubbleIn = bubble.cloneNode();
            bubbleIn.classList.add('is-in');
            bubble.classList.add('is-out');
            loadPromises.push(...results.map((result) => result.loadPromise));
            container.classList.add('theme-container');
            await Promise.all(loadPromises);
            if(!middleware())
                return container;
            if(emoticonContainer)
                container.append(emoticonContainer);
            container.append(bubbleIn, bubble);
            return container;
}));
        if(!middleware() || disposed)
            return;
        scrollable.append(...containers);
        requestAnimationFrame(() => {
            if(!disposed)
                scrollable.container.style.opacity = '1';
        });
};
    const loadThemes = async() => {
        const themes = await backend.themes.getThemes();
        if(!disposed && themes)
            await buildThemes(themes);
};
    const mount = (mountHost) => {
        if(mounted || disposed)
            return;
        mounted = true;
        host = mountHost;
        scrollable = new ScrollableX(null);
        scrollable.container.classList.add('themes-container');
        scrollable.container.style.opacity = '0';
        scrollable.container.style.transition = 'opacity .2s ease';
        host.append(scrollable.container);
        attachClickEvent(scrollable.container, (event) => {
            const container = event.target.closest('.theme-container');
            if(!container)
                return;
            const item = themesMap.get(container);
            if(!item)
                return;
            options.onSelect(item.theme);
            animateSelection(item);
        }, {listenerSetter});
        void loadThemes();
    };
    const setSelectedId = (id) => {
        selectedId = id;
        updateActiveSelection();
    };
    const setBaseTheme = (nextBaseTheme) => {
        if(baseTheme === nextBaseTheme)
            return;
        baseTheme = nextBaseTheme;
        themesMap.forEach((item) => applyThemeOnItem(item));
        updateActiveSelection();
        recenterActiveSelection();
    };
    const dispose = () => {
        if(disposed)
            return;
        disposed = true;
        listenerSetter.removeAll();
        animationTimeouts.forEach((timeout) => window.clearTimeout(timeout));
        animationTimeouts.clear();
        wallpaperDisposers.forEach((disposeWallpaper) => disposeWallpaper());
        wallpaperDisposers.length = 0;
        middlewareHelper.destroy();
        scrollable === null || scrollable === void 0 ? void 0 : scrollable.destroy();
        scrollable === null || scrollable === void 0 ? void 0 : scrollable.container.remove();
        themesMap.clear();
        host = undefined;
        scrollable = undefined;
    };
    return {mount, setSelectedId, setBaseTheme, dispose};
}
