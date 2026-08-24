var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { ScrollableX } from '@components/scrollable';
import { AppBackgroundTab } from '@components/vueTabs/chatBackgroundModel';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import { IS_SAFARI } from '@environment/userAgent';
import { DEFAULT_THEME } from '@config/state';
import rootScope from '@lib/rootScope';
import themeController from '@helpers/themeController';
import liteMode from '@helpers/liteMode';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import { getThemePreview, getThemeWallpaperPreviews } from '@/vue/chat/chatThemesPickerModel';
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
    const getBaseTheme = () => baseTheme !== null && baseTheme !== void 0 ? baseTheme : themeController.getBaseThemeForName(themeController.getTheme().name);
    const applyThemeOnItem = (item) => {
        var _a;
        const base = getBaseTheme();
        const isNight = base === 'baseThemeNight' || base === 'baseThemeTinted';
        const { virtualTheme } = getThemePreview(item.theme, base);
        themeController.applyTheme(virtualTheme, item.container);
        const previous = item.container.querySelector('.background-item');
        previous === null || previous === void 0 ? void 0 : previous.remove();
        const wallPaperContainer = (_a = item.wallPaperContainers[base]) !== null && _a !== void 0 ? _a : item.wallPaperContainers[isNight ? 'baseThemeNight' : 'baseThemeClassic'];
        if (wallPaperContainer) {
            item.container.prepend(wallPaperContainer);
        }
    };
    const updateActiveSelection = () => {
        var _a;
        if (!scrollable)
            return;
        (_a = scrollable.container.querySelector('.active')) === null || _a === void 0 ? void 0 : _a.classList.remove('active');
        themesMap.forEach((item) => {
            var _a;
            if (String((_a = item.theme.id) !== null && _a !== void 0 ? _a : '') === selectedId) {
                item.container.classList.add('active');
            }
        });
    };
    const recenterActiveSelection = () => {
        if (!scrollable || !options.recenterOnBaseChange)
            return;
        const active = scrollable.container.querySelector('.active');
        if (active)
            scrollable.scrollIntoViewNew({ element: active, position: 'center', axis: 'x' });
    };
    const animateSelection = (item) => {
        lastOnFrameNo === null || lastOnFrameNo === void 0 ? void 0 : lastOnFrameNo(-1);
        if (!item.player || !liteMode.isAvailable('animations'))
            return;
        if (IS_SAFARI) {
            if (item.player.paused)
                item.player.restart();
            return;
        }
        if (item.player.paused)
            item.player.stop(true);
        item.player.el[0].style.transform = 'scale(2)';
        const onFrameNo = lastOnFrameNo = (frameNo) => {
            if (item.player.maxFrame === frameNo || frameNo === -1) {
                item.player.el[0].style.transform = '';
                item.player.removeEventListener('enterFrame', onFrameNo);
                if (lastOnFrameNo === onFrameNo)
                    lastOnFrameNo = undefined;
            }
        };
        const timeout = window.setTimeout(() => {
            animationTimeouts.delete(timeout);
            if (disposed || lastOnFrameNo !== onFrameNo)
                return;
            item.player.play();
            item.player.addEventListener('enterFrame', onFrameNo);
        }, 250);
        animationTimeouts.add(timeout);
    };
    const buildThemes = (themes) => __awaiter(this, void 0, void 0, function* () {
        if (!scrollable || disposed)
            return;
        const defaultThemes = themes.filter((theme) => theme.pFlags.default);
        defaultThemes.unshift(DEFAULT_THEME);
        const containers = yield Promise.all(defaultThemes.map((theme) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const container = document.createElement('div');
            const item = { container, theme, wallPaperContainers: {} };
            const results = getThemeWallpaperPreviews(theme).map(({ baseTheme: previewBaseTheme, wallpaper }) => {
                const result = AppBackgroundTab.addWallPaper(wallpaper, undefined, previewBaseTheme);
                if (!result)
                    return undefined;
                item.wallPaperContainers[previewBaseTheme] = result.container;
                wallpaperDisposers.push(result.dispose);
                return result;
            }).filter(Boolean);
            themesMap.set(container, item);
            applyThemeOnItem(item);
            if (String((_a = theme.id) !== null && _a !== void 0 ? _a : '') === selectedId) {
                container.classList.add('active');
            }
            const loadPromises = [];
            let emoticonContainer;
            if (theme.emoticon) {
                emoticonContainer = document.createElement('div');
                emoticonContainer.classList.add('theme-emoticon');
                const size = 28 * 1.75;
                wrapStickerEmoji({
                    div: emoticonContainer,
                    width: size,
                    height: size,
                    emoji: theme.emoticon,
                    managers: rootScope.managers,
                    loadPromises,
                    middleware,
                    play: false,
                    group: 'none'
                }).then(({ render }) => render).then((player) => {
                    item.player = player;
                });
            }
            const bubble = document.createElement('div');
            bubble.classList.add('theme-bubble');
            const bubbleIn = bubble.cloneNode();
            bubbleIn.classList.add('is-in');
            bubble.classList.add('is-out');
            loadPromises.push(...results.map((result) => result.loadPromise));
            container.classList.add('theme-container');
            yield Promise.all(loadPromises);
            if (!middleware())
                return container;
            if (emoticonContainer)
                container.append(emoticonContainer);
            container.append(bubbleIn, bubble);
            return container;
        })));
        if (!middleware() || disposed)
            return;
        scrollable.append(...containers);
        requestAnimationFrame(() => {
            if (!disposed)
                scrollable.container.style.opacity = '1';
        });
    });
    const loadThemes = () => __awaiter(this, void 0, void 0, function* () {
        const themes = yield rootScope.managers.appThemesManager.getThemes();
        if (!disposed && themes)
            yield buildThemes(themes);
    });
    const mount = (mountHost) => {
        if (mounted || disposed)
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
            if (!container)
                return;
            const item = themesMap.get(container);
            if (!item)
                return;
            options.onSelect(item.theme);
            animateSelection(item);
        }, { listenerSetter });
        void loadThemes();
    };
    const setSelectedId = (id) => {
        selectedId = id;
        updateActiveSelection();
    };
    const setBaseTheme = (nextBaseTheme) => {
        if (baseTheme === nextBaseTheme)
            return;
        baseTheme = nextBaseTheme;
        themesMap.forEach((item) => applyThemeOnItem(item));
        updateActiveSelection();
        recenterActiveSelection();
    };
    const dispose = () => {
        if (disposed)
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
    return { mount, setSelectedId, setBaseTheme, dispose };
}
