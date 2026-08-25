var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import { blendWallpaperForTinted } from '@config/themePresets';
import appDownloadManager from '@lib/appDownloadManager';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import deferredPromise from '@helpers/cancellablePromise';
import { averageColor, averageColorFromCanvas } from '@helpers/averageColor';
import highlightingColor from '@helpers/highlightingColor';
import { getColorsFromWallPaper, hexaToRgba } from '@helpers/color';
import { renderImageFromUrlPromise } from '@helpers/dom/renderImageFromUrl';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import scaleMediaElement from '@helpers/canvas/scaleMediaElement';
import { MediaSize } from '@helpers/mediaSize';
import requestFile from '@helpers/files/requestFile';
import findUpClassName from '@helpers/dom/findUpClassName';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import markGridCornerItem, { GRID_CORNER_CLASSES } from '@helpers/dom/markGridCornerItem';
import ListenerSetter from '@helpers/listenerSetter';
import LazyLoadQueue from '@components/lazyLoadQueue';
import ProgressivePreloader from '@components/preloader';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import themeController from '@helpers/themeController';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import throttle from '@helpers/schedulers/throttle';
import ColorPicker from '@components/colorPicker';
import { createColorWallPaper, getWallPaperColorHex, isColorWallPaper, needBlur, subscribeToChatBackgroundSettings } from '@components/vueTabs/chatBackgroundStateModel';
export { BACKGROUND_COLORS, createColorWallPaper, getWallPaperColorHex, isColorWallPaper, needBlur } from '@components/vueTabs/chatBackgroundStateModel';
export const getWallPaperKey = (wallPaper) => '' + wallPaper.id;
// The thumbnail renderer is intentionally kept behind this static surface. It is shared by both
// Vue settings surfaces and uses only DOM/media-manager ownership.
export class AppBackgroundTab {
    static addWallPaper(wallPaper, container = document.createElement('div'), forBaseTheme, size = { width: 72, height: 96 }, lazyLoadQueue) {
        const colors = getColorsFromWallPaper(wallPaper);
        const hasFile = wallPaper._ === 'wallPaper';
        const isPattern = hasFile && !!wallPaper.pFlags.pattern;
        if (hasFile && isPattern && !colors)
            return;
        container.classList.add('background-item');
        container.dataset.id = '' + wallPaper.id;
        const media = document.createElement('div');
        media.classList.add('background-item-media');
        const skeletonStops = colors ? colors.split(',') : undefined;
        media.style.background = skeletonStops ?
            (skeletonStops.length > 1 ? `linear-gradient(135deg, ${skeletonStops.join(', ')})` : skeletonStops[0]) :
            '#000';
        container.append(media);
        const deferred = deferredPromise();
        let download;
        let disposed = false;
        const mount = async () => {
            if (disposed)
                return deferred;
            if (hasFile && wallPaper.document) {
                try {
                    const cacheContext = await rootScope.managers.thumbsStorage.getCacheContext(wallPaper.document);
                    const url = cacheContext.url || await (download = appDownloadManager.downloadMediaURL({
                        media: wallPaper.document,
                        queueId: 0
                    }));
                    if (!disposed && url) {
                        media.style.backgroundImage = `${skeletonStops ? `linear-gradient(135deg, ${skeletonStops.join(', ')}), ` : ''}url(${JSON.stringify(url)})`;
                        media.style.backgroundBlendMode = isPattern ? 'soft-light' : '';
                        media.style.backgroundPosition = 'center';
                        media.style.backgroundSize = 'cover';
                    }
                }
                finally {
                    deferred.resolve();
                }
            }
            else {
                deferred.resolve();
            }
            return deferred;
        };
        const dispose = () => {
            disposed = true;
            download?.cancel?.();
            media.style.backgroundImage = '';
        };
        if (lazyLoadQueue) {
            lazyLoadQueue.push({ div: container, load: () => mount() });
        }
        else {
            mount();
        }
        return {
            container,
            media,
            loadPromise: deferred,
            dispose
        };
    }
}
_a = AppBackgroundTab;
AppBackgroundTab.tempId = 0;
AppBackgroundTab.setBackgroundDocument = (wallPaper, themeSettings) => {
    const tempId = ++_a.tempId;
    const middleware = () => tempId === _a.tempId;
    const doc = wallPaper.document;
    const deferred = deferredPromise();
    let download;
    const downloadWallPaper = () => appDownloadManager.downloadMediaURL({
        media: doc,
        queueId: appImManager.chat.bubbles ? appImManager.chat.bubbles.lazyLoadQueue.queueId : 0
    });
    if (doc) {
        download = downloadWallPaper();
        deferred.addNotifyListener = download.addNotifyListener.bind(download);
        deferred.cancel = download.cancel;
    }
    else {
        download = Promise.resolve();
    }
    download.then(() => __awaiter(void 0, void 0, void 0, function* () {
        if (!middleware()) {
            deferred.resolve();
            return;
        }
        const hadSettings = !!themeSettings;
        themeSettings !== null && themeSettings !== void 0 ? themeSettings : (themeSettings = themeController.getThemeSettings(themeController.getTheme()));
        if (!hadSettings && themeController.getTheme().name === 'tinted') {
            wallPaper = blendWallpaperForTinted(wallPaper, themeSettings.accent_color);
        }
        const onReady = (url) => {
            let getPixelPromise;
            const backgroundColor = getColorsFromWallPaper(wallPaper);
            if (url && !backgroundColor) {
                getPixelPromise = averageColor(url);
            }
            else {
                const { canvas } = ChatBackgroundGradientRenderer.create(backgroundColor);
                getPixelPromise = Promise.resolve(averageColorFromCanvas(canvas));
            }
            const slug = wallPaper.slug;
            Promise.all([
                getPixelPromise,
                ChatBackgroundStore.saveWallPaperToCache(slug, url)
            ]).then(([pixel]) => {
                if (!middleware()) {
                    deferred.resolve();
                    return;
                }
                const hsla = highlightingColor(Array.from(pixel));
                if (hadSettings) {
                    themeSettings.wallpaper = wallPaper;
                    themeSettings.highlightingColor = hsla;
                }
                else {
                    void themeController.setWallpaperForCurrentTheme(wallPaper, hsla);
                }
                appImManager.applyCurrentTheme({
                    slug,
                    backgroundUrl: url,
                    broadcastEvent: true
                }).then(deferred.resolve.bind(deferred));
            });
        };
        if (!doc) {
            onReady();
            return;
        }
        const cacheContext = yield rootScope.managers.thumbsStorage.getCacheContext(doc);
        if (needBlur(wallPaper)) {
            setTimeout(() => __awaiter(void 0, void 0, void 0, function* () {
                try {
                    if (!middleware()) {
                        deferred.resolve();
                        return;
                    }
                    const currentCacheContext = yield rootScope.managers.thumbsStorage.getCacheContext(doc);
                    const sourceUrl = currentCacheContext.url || (yield downloadWallPaper());
                    if (!middleware()) {
                        deferred.resolve();
                        return;
                    }
                    const url = yield ChatBackgroundStore.blurWallPaperImage(sourceUrl);
                    if (!middleware()) {
                        deferred.resolve();
                        return;
                    }
                    onReady(url);
                }
                catch (error) {
                    deferred.reject(error);
                }
            }), 200);
        }
        else if (middleware()) {
            onReady(cacheContext.url);
        }
    }));
    return deferred;
};
export function createChatBackgroundController({tab, grid, onStateChange, settingsAdapter = createAppSettingsContract(), theme = themeController}) {
    const wallPapersByElement = new Map();
    const elementsByKey = new Map();
    const clicked = new Set();
    const previewDisposers = [];
    const lazyLoadQueue = new LazyLoadQueue();
    const listenerSetter = new ListenerSetter();
    let loaded = false;
    let disposed = false;
    let mounted = false;
    const getTheme = () => theme.getTheme();
    const getActiveThemeSettings = () => theme.getThemeSettings(getTheme());
    const emitState = () => {
        var _b, _c;
        const wallPaper = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        onStateChange({
            loaded,
            blurChecked: needBlur(wallPaper, false),
            blurDisabled: !wallPaper || wallPaper._ === 'wallPaperNoFile' || !!((_c = wallPaper.pFlags) === null || _c === void 0 ? void 0 : _c.pattern)
        });
    };
    const changeWallPaperBlur = async (wallPaper, blur) => {
        const activeSettings = getActiveThemeSettings();
        const nextWallPaper = {
            ...wallPaper,
            settings: {
                ...(wallPaper.settings || {_: 'wallPaperSettings'}),
                pFlags: {
                    ...wallPaper.settings?.pFlags,
                    blur: blur || undefined
                }
            }
        };
        await theme.setWallpaperForCurrentTheme(nextWallPaper, activeSettings?.highlightingColor);
        return nextWallPaper;
    };
    const setBackgroundDocument = (wallPaper, themeSettings) => __awaiter(this, void 0, void 0, function* () {
        var _b;
        const state = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        if (state && state._ !== 'wallPaperNoFile') {
            wallPaper = yield changeWallPaperBlur(wallPaper, needBlur(state, false));
        }
        return AppBackgroundTab.setBackgroundDocument(wallPaper, themeSettings);
    });
    const setActive = () => {
        var _b, _c, _d;
        const active = grid.querySelector('.active');
        const target = elementsByKey.get('' + ((_d = (_c = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper) === null || _c === void 0 ? void 0 : _c.id) !== null && _d !== void 0 ? _d : ''));
        if (active === target) {
            emitState();
            return;
        }
        active === null || active === void 0 ? void 0 : active.classList.remove('active', ...GRID_CORNER_CLASSES);
        if (target) {
            target.classList.add('active');
            markGridCornerItem(grid, target);
        }
        emitState();
    };
    const addWallPaper = (wallPaper, append = true) => {
        var _b, _c, _d;
        const result = AppBackgroundTab.addWallPaper(wallPaper, undefined, undefined, undefined, lazyLoadQueue);
        if (!result)
            return result;
        const { container, media, dispose } = result;
        container.classList.add('grid-item');
        media.classList.add('grid-item-media');
        previewDisposers.push(dispose);
        const key = getWallPaperKey(wallPaper);
        wallPapersByElement.set(container, wallPaper);
        elementsByKey.set(key, container);
        if ('' + ((_d = (_c = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper) === null || _c === void 0 ? void 0 : _c.id) !== null && _d !== void 0 ? _d : '') === key)
            container.classList.add('active');
        grid[append ? 'append' : 'prepend'](container);
        return result;
    };
    const buildGrid = (wallPapers) => {
        var _b, _c;
        if (disposed || loaded)
            return;
        wallPapers.forEach((wallPaper) => addWallPaper(wallPaper));
        markGridCornerItem(grid, grid.querySelector('.active'));
        loaded = true;
        const wallPaper = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        onStateChange({
            loaded,
            blurChecked: needBlur(wallPaper, false),
            blurDisabled: !wallPaper || wallPaper._ === 'wallPaperNoFile' || !!((_c = wallPaper.pFlags) === null || _c === void 0 ? void 0 : _c.pattern)
        });
    };
    const onGridClick = (event) => {
        const target = findUpClassName(event.target, 'grid-item');
        if (!target)
            return;
        const wallPaper = wallPapersByElement.get(target);
        if (!wallPaper)
            return;
        if (wallPaper._ === 'wallPaperNoFile') {
            void setBackgroundDocument(wallPaper);
            return;
        }
        const key = getWallPaperKey(wallPaper);
        if (clicked.has(key))
            return;
        clicked.add(key);
        const doc = wallPaper.document;
        const preloader = new ProgressivePreloader({ cancelable: true, tryAgainOnFail: false });
        const load = () => __awaiter(this, void 0, void 0, function* () {
            const promise = setBackgroundDocument(wallPaper);
            const cacheContext = yield rootScope.managers.thumbsStorage.getCacheContext(doc);
            if (!cacheContext.url || needBlur(wallPaper))
                preloader.attach(target, true, promise);
        });
        preloader.construct();
        attachClickEvent(target, (event) => {
            if (preloader.preloader.parentElement) {
                preloader.onClick(event);
                preloader.detach();
            }
            else {
                void load();
            }
        }, { listenerSetter });
        void load();
    };
    const upload = () => __awaiter(this, void 0, void 0, function* () {
        const file = yield requestFile('image/x-png,image/png,image/jpeg');
        if (!file || disposed)
            return;
        let uploadFile = file;
        if (uploadFile.name.endsWith('.png')) {
            const img = document.createElement('img');
            const url = URL.createObjectURL(uploadFile);
            try {
                yield renderImageFromUrlPromise(img, url, false);
                const mimeType = 'image/jpeg';
                const { blob } = yield scaleMediaElement({ media: img, size: new MediaSize(img.naturalWidth, img.naturalHeight), mimeType });
                uploadFile = new File([blob], uploadFile.name.replace(/\.png$/, '.jpg'), { type: mimeType });
            }
            finally {
                clearMediaElementSource(img);
                URL.revokeObjectURL(url);
            }
        }
        const wallPaper = yield rootScope.managers.appDocsManager.prepareWallPaperUpload(uploadFile);
        const uploadDoc = wallPaper.document;
        if (uploadDoc) {
            const cacheContext = yield rootScope.managers.thumbsStorage.getCacheContext(uploadDoc);
            ChatBackgroundStore.setBackgroundUrlToCache({
                slug: wallPaper.slug,
                url: cacheContext.url
            });
        }
        const uploadPromise = rootScope.managers.appDocsManager.uploadWallPaper(wallPaper.id);
        const uploadDeferred = appDownloadManager.getNewDeferredForUpload(uploadFile.name, uploadPromise);
        const deferred = deferredPromise();
        deferred.addNotifyListener = uploadDeferred.addNotifyListener.bind(uploadDeferred);
        deferred.cancel = uploadDeferred.cancel;
        const key = getWallPaperKey(wallPaper);
        const result = yield addWallPaper(wallPaper, false);
        if (!result || disposed)
            return;
        const { container } = result;
        clicked.add(key);
        uploadDeferred.then((uploadedWallPaper) => {
            clicked.delete(key);
            elementsByKey.delete(key);
            wallPapersByElement.set(container, uploadedWallPaper);
            elementsByKey.set(getWallPaperKey(uploadedWallPaper), container);
            void setBackgroundDocument(uploadedWallPaper).then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        }, deferred.reject.bind(deferred));
        const releaseUploadPreview = () => {
            ChatBackgroundStore.deleteBackgroundUrlFromCache({ slug: wallPaper.slug });
        };
        deferred.then(releaseUploadPreview, releaseUploadPreview);
        deferred.catch(() => container.remove());
        const preloader = new ProgressivePreloader({ isUpload: true, cancelable: true, tryAgainOnFail: false });
        preloader.attach(container, false, deferred);
    });
    const reset = () => {
        void theme.resetActiveTheme().then(() => emitState());
    };
    const setBlur = (blur) => __awaiter(this, void 0, void 0, function* () {
        var _b, _c;
        const activeWallPaper = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        if (!activeWallPaper || activeWallPaper._ === 'wallPaperNoFile' || ((_c = activeWallPaper.pFlags) === null || _c === void 0 ? void 0 : _c.pattern))
            return;
        yield changeWallPaperBlur(activeWallPaper, blur);
        emitState();
        setTimeout(() => {
            if (disposed)
                return;
            const active = grid.querySelector('.active');
            if (!active)
                return;
            const wallpaper = wallPapersByElement.get(active);
            if (!wallpaper || wallpaper._ === 'wallPaperNoFile' || wallpaper.pFlags.pattern)
                return;
            void setBackgroundDocument(wallpaper);
        }, 100);
    });
    const mount = () => {
        if (mounted || disposed)
            return;
        mounted = true;
        tab.container.classList.add('background-container', 'background-image-container');
        listenerSetter.add(grid)('click', onGridClick);
        listenerSetter.add(rootScope)('background_change', setActive);
        emitState();
        if (ChatBackgroundStore.cachedWallPapers)
            buildGrid(ChatBackgroundStore.cachedWallPapers);
        void rootScope.managers.appThemesManager.getWallPapers().then((wallPapers) => {
            if (disposed)
                return;
            ChatBackgroundStore.cachedWallPapers = wallPapers;
            buildGrid(wallPapers);
        });
    };
    const dispose = () => {
        if (disposed)
            return;
        disposed = true;
        listenerSetter.removeAll();
        previewDisposers.forEach((disposePreview) => disposePreview());
        lazyLoadQueue.clear();
        tab.container.classList.remove('background-container', 'background-image-container');
    };
    const subscribeSettings = (lifecycle) => subscribeToChatBackgroundSettings(settingsAdapter, setActive, lifecycle);
    return {
        mount,
        upload: () => void upload(),
        reset,
        setBlur,
        syncSettings: setActive,
        subscribeSettings,
        dispose
    };
}
export function createBackgroundColorController({ tab, colorPickerHost, grid, onActiveColorChange }) {
    const colorPicker = new ColorPicker();
    const listenerSetter = new ListenerSetter();
    const applyColor = throttle((hex, updateColorPicker = true) => {
        if (updateColorPicker) {
            colorPicker.setColor(hex);
            return;
        }
        const settings = themeController.getThemeSettings(themeController.getTheme());
        if (!settings)
            return;
        let wallPaper = createColorWallPaper(hex);
        if (themeController.getTheme().name === 'tinted') {
            wallPaper = blendWallpaperForTinted(wallPaper, settings.accent_color);
        }
        const hsla = highlightingColor(hexaToRgba(hex));
        void themeController.setWallpaperForCurrentTheme(wallPaper, hsla);
        void appImManager.applyCurrentTheme({ broadcastEvent: true });
        setActive();
    }, 16, true);
    let resizeDispose;
    let disposed = false;
    const setActive = () => {
        var _b, _c;
        const active = grid.querySelector('.active');
        const wallPaper = (_b = themeController.getThemeSettings(themeController.getTheme())) === null || _b === void 0 ? void 0 : _b.wallpaper;
        const targetColor = (_c = getWallPaperColorHex(wallPaper)) === null || _c === void 0 ? void 0 : _c.toLowerCase();
        const target = targetColor ? grid.querySelector(`.grid-item[data-color="${targetColor}"]`) : null;
        if (active !== target) {
            active === null || active === void 0 ? void 0 : active.classList.remove('active', ...GRID_CORNER_CLASSES);
            if (target) {
                target.classList.add('active');
                markGridCornerItem(grid, target);
            }
        }
        onActiveColorChange(targetColor);
    };
    const onColorChange = (color) => {
        applyColor(color.hex, false);
    };
    const mount = () => {
        var _b;
        if (disposed)
            return;
        tab.container.classList.add('background-container', 'background-color-container');
        colorPickerHost.append(colorPicker.container);
        resizeDispose = colorPicker.attachAutoResize();
        const wallPaper = (_b = themeController.getThemeSettings(themeController.getTheme())) === null || _b === void 0 ? void 0 : _b.wallpaper;
        const color = getWallPaperColorHex(wallPaper);
        if (isColorWallPaper(wallPaper))
            colorPicker.onChange = onColorChange;
        colorPicker.setColor(color || '#cccccc');
        if (!isColorWallPaper(wallPaper))
            colorPicker.onChange = onColorChange;
        listenerSetter.add(rootScope)('background_change', setActive);
        setActive();
    };
    const selectColor = (color) => {
        applyColor(color);
    };
    const dispose = () => {
        if (disposed)
            return;
        disposed = true;
        colorPicker.onChange = undefined;
        resizeDispose === null || resizeDispose === void 0 ? void 0 : resizeDispose();
        listenerSetter.removeAll();
        colorPicker.container.remove();
        tab.container.classList.remove('background-container', 'background-color-container');
    };
    return { mount, selectColor, dispose };
}
