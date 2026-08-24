import {blendWallpaperForTinted} from '@config/themePresets';
import {Document, WallPaper} from '@layer';
import type {BaseTheme} from '@layer';
import {render} from 'solid-js/web';
import type {MyDocument} from '@appManagers/appDocsManager';
import appDownloadManager, {AppDownloadManager} from '@lib/appDownloadManager';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import {ChatBackground as ChatBackgroundLayer} from '@components/chat/bubbles/chatBackground';
import deferredPromise, {CancellablePromise} from '@helpers/cancellablePromise';
import {averageColor, averageColorFromCanvas} from '@helpers/averageColor';
import highlightingColor from '@helpers/highlightingColor';
import {getColorsFromWallPaper, hexaToRgba} from '@helpers/color';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';
import {MediaSize} from '@helpers/mediaSize';
import requestFile from '@helpers/files/requestFile';
import findUpClassName from '@helpers/dom/findUpClassName';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import markGridCornerItem, {GRID_CORNER_CLASSES} from '@helpers/dom/markGridCornerItem';
import ListenerSetter from '@helpers/listenerSetter';
import LazyLoadQueue from '@components/lazyLoadQueue';
import ProgressivePreloader from '@components/preloader';
import {createAppSettingsAdapter} from '@/vue/adapters';
import type {AppTheme, AppThemeSettings, StateSettings} from '@config/state';
import themeController from '@helpers/themeController';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import throttle from '@helpers/schedulers/throttle';
import ColorPicker, {ColorPickerColor} from '@components/colorPicker';
import type {SliderSuperTab} from '@components/slider';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {
  BACKGROUND_COLORS,
  createColorWallPaper,
  getWallPaperColorHex,
  isColorWallPaper,
  needBlur
} from '@components/vueTabs/chatBackgroundStateModel';

export {
  BACKGROUND_COLORS,
  createColorWallPaper,
  getWallPaperColorHex,
  isColorWallPaper,
  needBlur
} from '@components/vueTabs/chatBackgroundStateModel';

export type ChatBackgroundTabBridge = VueTabBridge & Pick<SliderSuperTab, 'container' | 'listenerSetter'>;

export type ChatBackgroundState = {
  loaded: boolean,
  blurChecked: boolean,
  blurDisabled: boolean
};

export const getWallPaperKey = (wallPaper: WallPaper) => '' + wallPaper.id;

// The thumbnail renderer is intentionally kept behind this static surface. It is shared by the
// Vue settings grid and the remaining Solid theme picker, but it never owns the tab's root DOM.
export class AppBackgroundTab {
  public static tempId = 0;

  public static addWallPaper(
    wallPaper: WallPaper,
    container = document.createElement('div'),
    forBaseTheme?: BaseTheme['_'],
    size: {width: number, height: number} = {width: 72, height: 96},
    lazyLoadQueue?: LazyLoadQueue
  ) {
    const colors = getColorsFromWallPaper(wallPaper);
    const hasFile = wallPaper._ === 'wallPaper';
    const isPattern = hasFile && !!(wallPaper as WallPaper.wallPaper).pFlags.pattern;
    if(hasFile && isPattern && !colors) return;

    container.classList.add('background-item');
    container.dataset.id = '' + wallPaper.id;

    const media = document.createElement('div');
    media.classList.add('background-item-media');
    const skeletonStops = colors ? colors.split(',') : undefined;
    media.style.background = skeletonStops ?
      (skeletonStops.length > 1 ? `linear-gradient(135deg, ${skeletonStops.join(', ')})` : skeletonStops[0]) :
      '#000';
    container.append(media);

    const themeName: AppTheme['name'] =
      forBaseTheme === 'baseThemeTinted' ? 'tinted' :
      forBaseTheme === 'baseThemeNight' ? 'night' :
      'day';
    const theme = {name: themeName} as AppTheme;

    const deferred = deferredPromise<void>();
    let disposeRoot: (() => void) | undefined;
    let disposed = false;
    const mount = () => {
      if(disposed) return deferred;
      disposeRoot = render(() => ChatBackgroundLayer({
        theme,
        wallPaper,
        transition: 'instant',
        width: size.width,
        height: size.height,
        onReady: () => deferred.resolve()
      }), media);
      return deferred;
    };
    const dispose = () => {
      disposed = true;
      disposeRoot?.();
    };

    if(lazyLoadQueue) {
      lazyLoadQueue.push({div: container, load: () => mount()});
    } else {
      mount();
    }

    return {
      container,
      media,
      loadPromise: deferred as Promise<void>,
      dispose
    };
  }

  public static setBackgroundDocument = (
    wallPaper: WallPaper,
    themeSettings?: AppThemeSettings
  ) => {
    const tempId = ++AppBackgroundTab.tempId;
    const middleware = () => tempId === AppBackgroundTab.tempId;
    const doc = (wallPaper as WallPaper.wallPaper).document as MyDocument;
    const deferred = deferredPromise<void>();
    let download: Promise<void> | ReturnType<AppDownloadManager['downloadMediaURL']>;
    const downloadWallPaper = () => appDownloadManager.downloadMediaURL({
      media: doc,
      queueId: appImManager.chat.bubbles ? appImManager.chat.bubbles.lazyLoadQueue.queueId : 0
    });
    if(doc) {
      download = downloadWallPaper();
      deferred.addNotifyListener = download.addNotifyListener.bind(download);
      deferred.cancel = download.cancel;
    } else {
      download = Promise.resolve();
    }

    download.then(async() => {
      if(!middleware()) {
        deferred.resolve();
        return;
      }

      const hadSettings = !!themeSettings;
      themeSettings ??= themeController.getThemeSettings(themeController.getTheme());
      if(!hadSettings && themeController.getTheme().name === 'tinted') {
        wallPaper = blendWallpaperForTinted(wallPaper, themeSettings.accent_color);
      }

      const onReady = (url?: string) => {
        let getPixelPromise: Promise<Uint8ClampedArray>;
        const backgroundColor = getColorsFromWallPaper(wallPaper);
        if(url && !backgroundColor) {
          getPixelPromise = averageColor(url);
        } else {
          const {canvas} = ChatBackgroundGradientRenderer.create(backgroundColor);
          getPixelPromise = Promise.resolve(averageColorFromCanvas(canvas));
        }

        const slug = (wallPaper as WallPaper.wallPaper).slug;
        Promise.all([
          getPixelPromise,
          ChatBackgroundStore.saveWallPaperToCache(slug, url)
        ]).then(([pixel]) => {
          if(!middleware()) {
            deferred.resolve();
            return;
          }

          const hsla = highlightingColor(Array.from(pixel) as any);
          if(hadSettings) {
            themeSettings.wallpaper = wallPaper;
            themeSettings.highlightingColor = hsla;
          } else {
            void themeController.setWallpaperForCurrentTheme(wallPaper, hsla);
          }

          appImManager.applyCurrentTheme({
            slug,
            backgroundUrl: url,
            broadcastEvent: true
          }).then(deferred.resolve.bind(deferred));
        });
      };

      if(!doc) {
        onReady();
        return;
      }

      const cacheContext = await rootScope.managers.thumbsStorage.getCacheContext(doc);
      if(needBlur(wallPaper)) {
        setTimeout(async() => {
          try {
            if(!middleware()) {
              deferred.resolve();
              return;
            }

            const currentCacheContext = await rootScope.managers.thumbsStorage.getCacheContext(doc);
            const sourceUrl = currentCacheContext.url || await downloadWallPaper();
            if(!middleware()) {
              deferred.resolve();
              return;
            }

            const url = await ChatBackgroundStore.blurWallPaperImage(sourceUrl);
            if(!middleware()) {
              deferred.resolve();
              return;
            }

            onReady(url);
          } catch(error) {
            deferred.reject(error);
          }
        }, 200);
      } else if(middleware()) {
        onReady(cacheContext.url);
      }
    });

    return deferred;
  };
}

type BackgroundControllerOptions = {
  tab: ChatBackgroundTabBridge,
  grid: HTMLDivElement,
  onStateChange: (state: ChatBackgroundState) => void
};

export type ChatBackgroundController = {
  mount: () => void,
  upload: () => void,
  reset: () => void,
  setBlur: (blur: boolean) => Promise<void>,
  dispose: () => void
};

export function createChatBackgroundController({tab, grid, onStateChange}: BackgroundControllerOptions): ChatBackgroundController {
  const wallPapersByElement = new Map<HTMLElement, WallPaper>();
  const elementsByKey = new Map<string, HTMLElement>();
  const clicked = new Set<string>();
  const solidRoots: (() => void)[] = [];
  const lazyLoadQueue = new LazyLoadQueue();
  const listenerSetter = new ListenerSetter();
  const settingsAdapter = createAppSettingsAdapter();
  let loaded = false;
  let disposed = false;
  let mounted = false;

  const getTheme = () => themeController.getTheme();
  const getActiveThemeSettings = () => themeController.getThemeSettings(getTheme());

  const emitState = () => {
    const wallPaper = getActiveThemeSettings()?.wallpaper;
    onStateChange({
      loaded,
      blurChecked: needBlur(wallPaper, false),
      blurDisabled: !wallPaper || wallPaper._ === 'wallPaperNoFile' || !!wallPaper.pFlags?.pattern
    });
  };

  const changeWallPaperBlur = async(wallPaper: WallPaper, blur: boolean) => {
    (wallPaper.settings ??= {_: 'wallPaperSettings', pFlags: {}}).pFlags.blur = blur || undefined;
    await rootScope.managers.appStateManager.pushToState('settings', settingsAdapter.getSnapshot() as unknown as StateSettings);
  };

  const setBackgroundDocument = async(wallPaper: WallPaper, themeSettings?: AppThemeSettings) => {
    const state = getActiveThemeSettings()?.wallpaper;
    if(state && state._ !== 'wallPaperNoFile') {
      await changeWallPaperBlur(wallPaper, needBlur(state, false));
    }
    return AppBackgroundTab.setBackgroundDocument(wallPaper, themeSettings);
  };

  const setActive = () => {
    const active = grid.querySelector('.active');
    const target = elementsByKey.get('' + (getActiveThemeSettings()?.wallpaper?.id ?? ''));
    if(active === target) {
      emitState();
      return;
    }

    active?.classList.remove('active', ...GRID_CORNER_CLASSES);
    if(target) {
      target.classList.add('active');
      markGridCornerItem(grid, target);
    }
    emitState();
  };

  const addWallPaper = (wallPaper: WallPaper, append = true) => {
    const result = AppBackgroundTab.addWallPaper(wallPaper, undefined, undefined, undefined, lazyLoadQueue);
    if(!result) return result;

    const {container, media, dispose} = result;
    container.classList.add('grid-item');
    media.classList.add('grid-item-media');
    solidRoots.push(dispose);

    const key = getWallPaperKey(wallPaper);
    wallPapersByElement.set(container, wallPaper);
    elementsByKey.set(key, container);
    if('' + (getActiveThemeSettings()?.wallpaper?.id ?? '') === key) container.classList.add('active');
    grid[append ? 'append' : 'prepend'](container);
    return result;
  };

  const buildGrid = (wallPapers: WallPaper[]) => {
    if(disposed || loaded) return;
    wallPapers.forEach((wallPaper) => addWallPaper(wallPaper));
    markGridCornerItem(grid, grid.querySelector('.active'));
    loaded = true;
    const wallPaper = getActiveThemeSettings()?.wallpaper;
    onStateChange({
      loaded,
      blurChecked: needBlur(wallPaper, false),
      blurDisabled: !wallPaper || wallPaper._ === 'wallPaperNoFile' || !!wallPaper.pFlags?.pattern
    });
  };

  const onGridClick = (event: MouseEvent) => {
    const target = findUpClassName(event.target, 'grid-item') as HTMLElement;
    if(!target) return;

    const wallPaper = wallPapersByElement.get(target);
    if(!wallPaper) return;
    if(wallPaper._ === 'wallPaperNoFile') {
      void setBackgroundDocument(wallPaper);
      return;
    }

    const key = getWallPaperKey(wallPaper);
    if(clicked.has(key)) return;
    clicked.add(key);

    const doc = wallPaper.document as MyDocument;
    const preloader = new ProgressivePreloader({cancelable: true, tryAgainOnFail: false});
    const load = async() => {
      const promise = setBackgroundDocument(wallPaper);
      const cacheContext = await rootScope.managers.thumbsStorage.getCacheContext(doc);
      if(!cacheContext.url || needBlur(wallPaper)) preloader.attach(target, true, promise);
    };

    preloader.construct();
    attachClickEvent(target, (event) => {
      if(preloader.preloader.parentElement) {
        preloader.onClick(event);
        preloader.detach();
      } else {
        void load();
      }
    }, {listenerSetter});
    void load();
  };

  const upload = async() => {
    const file = await requestFile('image/x-png,image/png,image/jpeg');
    if(!file || disposed) return;
    let uploadFile = file;
    if(uploadFile.name.endsWith('.png')) {
      const img = document.createElement('img');
      const url = URL.createObjectURL(uploadFile);
      try {
        await renderImageFromUrlPromise(img, url, false);
        const mimeType = 'image/jpeg';
        const {blob} = await scaleMediaElement({media: img, size: new MediaSize(img.naturalWidth, img.naturalHeight), mimeType});
        uploadFile = new File([blob], uploadFile.name.replace(/\.png$/, '.jpg'), {type: mimeType});
      } finally {
        clearMediaElementSource(img);
        URL.revokeObjectURL(url);
      }
    }

    const wallPaper = await rootScope.managers.appDocsManager.prepareWallPaperUpload(uploadFile);
    const uploadDoc = (wallPaper as WallPaper.wallPaper).document as Document.document;
    if(uploadDoc) {
      const cacheContext = await rootScope.managers.thumbsStorage.getCacheContext(uploadDoc);
      ChatBackgroundStore.setBackgroundUrlToCache({
        slug: (wallPaper as WallPaper.wallPaper).slug,
        url: cacheContext.url
      });
    }

    const uploadPromise = rootScope.managers.appDocsManager.uploadWallPaper(wallPaper.id);
    const uploadDeferred: CancellablePromise<any> = appDownloadManager.getNewDeferredForUpload(uploadFile.name, uploadPromise);
    const deferred = deferredPromise<void>();
    deferred.addNotifyListener = uploadDeferred.addNotifyListener.bind(uploadDeferred);
    deferred.cancel = uploadDeferred.cancel;
    const key = getWallPaperKey(wallPaper);
    const result = await addWallPaper(wallPaper, false);
    if(!result || disposed) return;
    const {container} = result;
    clicked.add(key);

    uploadDeferred.then((uploadedWallPaper) => {
      clicked.delete(key);
      elementsByKey.delete(key);
      wallPapersByElement.set(container, uploadedWallPaper);
      elementsByKey.set(getWallPaperKey(uploadedWallPaper), container);
      void setBackgroundDocument(uploadedWallPaper).then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
    }, deferred.reject.bind(deferred));

    const releaseUploadPreview = () => {
      ChatBackgroundStore.deleteBackgroundUrlFromCache({slug: (wallPaper as WallPaper.wallPaper).slug});
    };
    deferred.then(releaseUploadPreview, releaseUploadPreview);
    deferred.catch(() => container.remove());

    const preloader = new ProgressivePreloader({isUpload: true, cancelable: true, tryAgainOnFail: false});
    preloader.attach(container, false, deferred);
  };

  const reset = () => {
    void themeController.resetActiveTheme().then(() => emitState());
  };

  const setBlur = async(blur: boolean) => {
    const wallPaper = getActiveThemeSettings()?.wallpaper;
    if(!wallPaper || wallPaper._ === 'wallPaperNoFile' || wallPaper.pFlags?.pattern) return;
    await changeWallPaperBlur(wallPaper, blur);
    emitState();
    setTimeout(() => {
      if(disposed) return;
      const active = grid.querySelector('.active') as HTMLElement;
      if(!active) return;
      const wallpaper = wallPapersByElement.get(active);
      if(!wallpaper || wallpaper._ === 'wallPaperNoFile' || wallpaper.pFlags.pattern) return;
      void setBackgroundDocument(wallpaper);
    }, 100);
  };

  const mount = () => {
    if(mounted || disposed) return;
    mounted = true;
    tab.container.classList.add('background-container', 'background-image-container');
    listenerSetter.add(grid)('click', onGridClick);
    listenerSetter.add(rootScope)('background_change', setActive);
    emitState();

    if(ChatBackgroundStore.cachedWallPapers) buildGrid(ChatBackgroundStore.cachedWallPapers);
    void rootScope.managers.appThemesManager.getWallPapers().then((wallPapers) => {
      if(disposed) return;
      ChatBackgroundStore.cachedWallPapers = wallPapers;
      buildGrid(wallPapers);
    });
  };

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    listenerSetter.removeAll();
    solidRoots.forEach((disposeRoot) => disposeRoot());
    lazyLoadQueue.clear();
    tab.container.classList.remove('background-container', 'background-image-container');
  };

  return {mount, upload: () => void upload(), reset, setBlur, dispose};
}

type BackgroundColorControllerOptions = {
  tab: ChatBackgroundTabBridge,
  colorPickerHost: HTMLDivElement,
  grid: HTMLDivElement,
  onActiveColorChange: (color: string | undefined) => void
};

export type BackgroundColorController = {
  mount: () => void,
  selectColor: (color: string) => void,
  dispose: () => void
};

export function createBackgroundColorController({
  tab,
  colorPickerHost,
  grid,
  onActiveColorChange
}: BackgroundColorControllerOptions): BackgroundColorController {
  const colorPicker = new ColorPicker();
  const listenerSetter = new ListenerSetter();
  const applyColor = throttle((hex: string, updateColorPicker = true) => {
    if(updateColorPicker) {
      colorPicker.setColor(hex);
      return;
    }

    const settings = themeController.getThemeSettings(themeController.getTheme());
    if(!settings) return;
    let wallPaper: WallPaper = createColorWallPaper(hex);
    if(themeController.getTheme().name === 'tinted') {
      wallPaper = blendWallpaperForTinted(wallPaper, settings.accent_color);
    }

    const hsla = highlightingColor(hexaToRgba(hex));
    void themeController.setWallpaperForCurrentTheme(wallPaper, hsla);
    void appImManager.applyCurrentTheme({broadcastEvent: true});
    setActive();
  }, 16, true);
  let resizeDispose: (() => void) | undefined;
  let disposed = false;

  const setActive = () => {
    const active = grid.querySelector('.active');
    const wallPaper = themeController.getThemeSettings(themeController.getTheme())?.wallpaper;
    const targetColor = getWallPaperColorHex(wallPaper)?.toLowerCase();
    const target = targetColor ? grid.querySelector(`.grid-item[data-color="${targetColor}"]`) : null;
    if(active !== target) {
      active?.classList.remove('active', ...GRID_CORNER_CLASSES);
      if(target) {
        target.classList.add('active');
        markGridCornerItem(grid, target);
      }
    }
    onActiveColorChange(targetColor);
  };

  const onColorChange = (color: ColorPickerColor) => {
    applyColor(color.hex, false);
  };

  const mount = () => {
    if(disposed) return;
    tab.container.classList.add('background-container', 'background-color-container');
    colorPickerHost.append(colorPicker.container);
    resizeDispose = colorPicker.attachAutoResize();
    const wallPaper = themeController.getThemeSettings(themeController.getTheme())?.wallpaper;
    const color = getWallPaperColorHex(wallPaper);
    if(isColorWallPaper(wallPaper)) colorPicker.onChange = onColorChange;
    colorPicker.setColor(color || '#cccccc');
    if(!isColorWallPaper(wallPaper)) colorPicker.onChange = onColorChange;
    listenerSetter.add(rootScope)('background_change', setActive);
    setActive();
  };

  const selectColor = (color: string) => {
    applyColor(color);
  };

  const dispose = () => {
    if(disposed) return;
    disposed = true;
    colorPicker.onChange = undefined;
    resizeDispose?.();
    listenerSetter.removeAll();
    colorPicker.container.remove();
    tab.container.classList.remove('background-container', 'background-color-container');
  };

  return {mount, selectColor, dispose};
}
