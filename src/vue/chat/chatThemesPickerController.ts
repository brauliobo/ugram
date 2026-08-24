import {ScrollableX} from '@components/scrollable';
import {AppBackgroundTab} from '@components/vueTabs/chatBackgroundModel';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import {getMiddleware} from '@helpers/middleware';
import {IS_SAFARI} from '@environment/userAgent';
import {DEFAULT_THEME} from '@config/state';
import type {BaseTheme, Theme} from '@layer';
import rootScope from '@lib/rootScope';
import themeController from '@helpers/themeController';
import liteMode from '@helpers/liteMode';
import LottiePlayer from '@lib/lottie/lottiePlayer';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import {
  getThemePreview,
  getThemeWallpaperPreviews
} from '@/vue/chat/chatThemesPickerModel';

type ThemeItem = {
  container: HTMLElement,
  theme: Theme,
  player?: LottiePlayer,
  wallPaperContainers: {[key in BaseTheme['_']]?: HTMLElement}
};

export type ChatThemesPickerControllerOptions = {
  selectedId: string,
  onSelect: (theme: Theme) => void,
  baseTheme?: BaseTheme['_'],
  recenterOnBaseChange?: boolean
};

export type ChatThemesPickerController = {
  mount: (host: HTMLDivElement) => void,
  setSelectedId: (id: string) => void,
  setBaseTheme: (baseTheme: BaseTheme['_'] | undefined) => void,
  dispose: () => void
};

export function createChatThemesPickerController(
  options: ChatThemesPickerControllerOptions
): ChatThemesPickerController {
  const middlewareHelper = getMiddleware();
  const middleware = middlewareHelper.get();
  const themesMap = new Map<HTMLElement, ThemeItem>();
  const wallpaperDisposers: (() => void)[] = [];
  const animationTimeouts = new Set<number>();
  const listenerSetter = new ListenerSetter();
  let scrollable: ScrollableX | undefined;
  let host: HTMLDivElement | undefined;
  let selectedId = options.selectedId;
  let baseTheme = options.baseTheme;
  let lastOnFrameNo: ((frameNo: number) => void) | undefined;
  let mounted = false;
  let disposed = false;

  const getBaseTheme = () =>
    baseTheme ?? themeController.getBaseThemeForName(themeController.getTheme().name);

  const applyThemeOnItem = (item: ThemeItem) => {
    const base = getBaseTheme();
    const isNight = base === 'baseThemeNight' || base === 'baseThemeTinted';
    const {virtualTheme} = getThemePreview(item.theme, base);
    themeController.applyTheme(virtualTheme, item.container);

    const previous = item.container.querySelector('.background-item');
    previous?.remove();

    const wallPaperContainer = item.wallPaperContainers[base] ??
      item.wallPaperContainers[isNight ? 'baseThemeNight' : 'baseThemeClassic'];
    if(wallPaperContainer) {
      item.container.prepend(wallPaperContainer);
    }
  };

  const updateActiveSelection = () => {
    if(!scrollable) return;

    scrollable.container.querySelector('.active')?.classList.remove('active');
    themesMap.forEach((item) => {
      if(String(item.theme.id ?? '') === selectedId) {
        item.container.classList.add('active');
      }
    });
  };

  const recenterActiveSelection = () => {
    if(!scrollable || !options.recenterOnBaseChange) return;

    const active = scrollable.container.querySelector('.active') as HTMLElement | null;
    if(active) scrollable.scrollIntoViewNew({element: active, position: 'center', axis: 'x'});
  };

  const animateSelection = (item: ThemeItem) => {
    lastOnFrameNo?.(-1);
    if(!item.player || !liteMode.isAvailable('animations')) return;

    if(IS_SAFARI) {
      if(item.player.paused) item.player.restart();
      return;
    }

    if(item.player.paused) item.player.stop(true);
    item.player.el[0].style.transform = 'scale(2)';

    const onFrameNo = lastOnFrameNo = (frameNo) => {
      if(item.player.maxFrame === frameNo || frameNo === -1) {
        item.player.el[0].style.transform = '';
        item.player.removeEventListener('enterFrame', onFrameNo);
        if(lastOnFrameNo === onFrameNo) lastOnFrameNo = undefined;
      }
    };

    const timeout = window.setTimeout(() => {
      animationTimeouts.delete(timeout);
      if(disposed || lastOnFrameNo !== onFrameNo) return;
      item.player.play();
      item.player.addEventListener('enterFrame', onFrameNo);
    }, 250);
    animationTimeouts.add(timeout);
  };

  const buildThemes = async(themes: Theme[]) => {
    if(!scrollable || disposed) return;

    const defaultThemes = themes.filter((theme) => theme.pFlags.default);
    defaultThemes.unshift(DEFAULT_THEME);

    const containers = await Promise.all(defaultThemes.map(async(theme) => {
      const container = document.createElement('div');
      const item: ThemeItem = {container, theme, wallPaperContainers: {}};
      const results = getThemeWallpaperPreviews(theme).map(({baseTheme: previewBaseTheme, wallpaper}) => {
        const result = AppBackgroundTab.addWallPaper(wallpaper, undefined, previewBaseTheme);
        if(!result) return undefined;
        item.wallPaperContainers[previewBaseTheme] = result.container;
        wallpaperDisposers.push(result.dispose);
        return result;
      }).filter(Boolean);

      themesMap.set(container, item);
      applyThemeOnItem(item);

      if(String(theme.id ?? '') === selectedId) {
        container.classList.add('active');
      }

      const loadPromises: Promise<any>[] = [];
      let emoticonContainer: HTMLElement;
      if(theme.emoticon) {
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
        }).then(({render}) => render).then((player) => {
          item.player = player as LottiePlayer;
        });
      }

      const bubble = document.createElement('div');
      bubble.classList.add('theme-bubble');
      const bubbleIn = bubble.cloneNode() as HTMLElement;
      bubbleIn.classList.add('is-in');
      bubble.classList.add('is-out');
      loadPromises.push(...results.map((result) => result.loadPromise));
      container.classList.add('theme-container');

      await Promise.all(loadPromises);
      if(!middleware()) return container;

      if(emoticonContainer) container.append(emoticonContainer);
      container.append(bubbleIn, bubble);
      return container;
    }));

    if(!middleware() || disposed) return;
    scrollable.append(...containers);
    requestAnimationFrame(() => {
      if(!disposed) scrollable.container.style.opacity = '1';
    });
  };

  const loadThemes = async() => {
    const themes = await rootScope.managers.appThemesManager.getThemes();
    if(!disposed && themes) await buildThemes(themes);
  };

  const mount = (mountHost: HTMLDivElement) => {
    if(mounted || disposed) return;
    mounted = true;
    host = mountHost;
    scrollable = new ScrollableX(null);
    scrollable.container.classList.add('themes-container');
    scrollable.container.style.opacity = '0';
    scrollable.container.style.transition = 'opacity .2s ease';
    host.append(scrollable.container);

    attachClickEvent(scrollable.container, (event) => {
      const container = (event.target as HTMLElement).closest('.theme-container') as HTMLElement | null;
      if(!container) return;

      const item = themesMap.get(container);
      if(!item) return;

      options.onSelect(item.theme);
      animateSelection(item);
    }, {listenerSetter});

    void loadThemes();
  };

  const setSelectedId = (id: string) => {
    selectedId = id;
    updateActiveSelection();
  };

  const setBaseTheme = (nextBaseTheme: BaseTheme['_'] | undefined) => {
    if(baseTheme === nextBaseTheme) return;
    baseTheme = nextBaseTheme;
    themesMap.forEach((item) => applyThemeOnItem(item));
    updateActiveSelection();
    recenterActiveSelection();
  };

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    listenerSetter.removeAll();
    animationTimeouts.forEach((timeout) => window.clearTimeout(timeout));
    animationTimeouts.clear();
    wallpaperDisposers.forEach((disposeWallpaper) => disposeWallpaper());
    wallpaperDisposers.length = 0;
    middlewareHelper.destroy();
    scrollable?.destroy();
    scrollable?.container.remove();
    themesMap.clear();
    host = undefined;
    scrollable = undefined;
  };

  return {mount, setSelectedId, setBaseTheme, dispose};
}
