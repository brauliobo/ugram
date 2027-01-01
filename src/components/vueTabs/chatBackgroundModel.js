var _a;
import { blendWallpaperForTinted } from '@config/themePresets';
import appDownloadManager from '@lib/appDownloadManager';
import appImManager from '@lib/appImManager';
import host, {HOST_EVENTS} from '@/host';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import deferredPromise from '@helpers/cancellablePromise';
import { averageColor, averageColorFromCanvas } from '@helpers/averageColor';
import highlightingColor from '@helpers/highlightingColor';
import {getColorsFromWallPaper} from '@helpers/wallPaperColors';
import {hexaToRgba} from '@helpers/color';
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
import backend from '@backend';
import {WallpaperKind} from '@backend/model';
export { BACKGROUND_COLORS, createColorWallPaper, getWallPaperColorHex, isColorWallPaper, needBlur } from '@components/vueTabs/chatBackgroundStateModel';
export const getWallPaperKey = (wallPaper) => '' + wallPaper.id;
// The thumbnail renderer is intentionally kept behind this static surface. It is shared by both
// Vue settings surfaces and uses only DOM/media-manager ownership.
export class AppBackgroundTab {
    static addWallPaper(wallPaper, container = document.createElement('div'), forBaseTheme, size = { width: 72, height: 96 }, lazyLoadQueue, getWallPaper) {
        const colors = getColorsFromWallPaper(wallPaper);
        const hasFile = backend.model.wallpaper.kind(wallPaper) === WallpaperKind.FILE;
        const isPattern = hasFile && backend.model.wallpaper.isPattern(wallPaper);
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
            const doc = getWallPaper?.()?.document || wallPaper.document;
            if (hasFile && doc) {
                try {
                    const cacheContext = await host.caches.getThumbContext(doc);
                    const url = cacheContext.url || await (download = appDownloadManager.downloadMediaURL({
                        media: doc,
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
    download.then(async() => {
        if (!middleware()) {
            deferred.resolve();
            return;
        }
        const hadSettings = !!themeSettings;
        themeSettings !== null && themeSettings !== void 0 ? themeSettings : (themeSettings = themeController.getThemeSettings(themeController.getTheme()));
        if (!hadSettings && themeController.getTheme().name === 'tinted') {
            wallPaper = blendWallpaperForTinted(wallPaper, backend.model.wallpaper.themeSettings(themeSettings)?.accentColor);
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
        const cacheContext = await host.caches.getThumbContext(doc);
        if (needBlur(wallPaper)) {
            setTimeout(async() => {
                try {
                    if (!middleware()) {
                        deferred.resolve();
                        return;
                    }
                    const currentCacheContext = await host.caches.getThumbContext(doc);
                    const sourceUrl = currentCacheContext.url || (await downloadWallPaper());
                    if (!middleware()) {
                        deferred.resolve();
                        return;
                    }
                    const url = await ChatBackgroundStore.blurWallPaperImage(sourceUrl);
                    if (!middleware()) {
                        deferred.resolve();
                        return;
                    }
                    onReady(url);
                }
                catch (error) {
                    deferred.reject(error);
                }
            }, 200);
        }
        else if (middleware()) {
            onReady(cacheContext.url);
        }
    });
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
            blurDisabled: !wallPaper || backend.model.wallpaper.kind(wallPaper) === WallpaperKind.SOLID || backend.model.wallpaper.isPattern(wallPaper)
        });
    };
    const changeWallPaperBlur = async(wallPaper, blur) => {
        const activeSettings = getActiveThemeSettings();
        const nextWallPaper = backend.model.wallpaper.withBlur(wallPaper, blur);
        await theme.setWallpaperForCurrentTheme(nextWallPaper, activeSettings?.highlightingColor);
        return nextWallPaper;
    };
    const setBackgroundDocument = async(wallPaper, themeSettings) => {
        var _b;
        const state = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        if (state && backend.model.wallpaper.kind(state) !== WallpaperKind.SOLID) {
            wallPaper = await changeWallPaperBlur(wallPaper, needBlur(state, false));
        }
        return AppBackgroundTab.setBackgroundDocument(wallPaper, themeSettings);
    };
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
        const result = AppBackgroundTab.addWallPaper(wallPaper, undefined, undefined, undefined, lazyLoadQueue, () => wallPapersByElement.get(result?.container) || wallPaper);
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
            blurDisabled: !wallPaper || backend.model.wallpaper.kind(wallPaper) === WallpaperKind.SOLID || backend.model.wallpaper.isPattern(wallPaper)
        });
    };
    const onGridClick = (event) => {
        const target = findUpClassName(event.target, 'grid-item');
        if (!target)
            return;
        const wallPaper = wallPapersByElement.get(target);
        if (!wallPaper)
            return;
        if (backend.model.wallpaper.kind(wallPaper) === WallpaperKind.SOLID) {
            void setBackgroundDocument(wallPaper);
            return;
        }
        const key = getWallPaperKey(wallPaper);
        if (clicked.has(key))
            return;
        clicked.add(key);
        const doc = wallPaper.document;
        const preloader = new ProgressivePreloader({ cancelable: true, tryAgainOnFail: false });
        const load = async() => {
            const promise = setBackgroundDocument(wallPaper);
            const cacheContext = await host.caches.getThumbContext(doc);
            if (!cacheContext.url || needBlur(wallPaper))
                preloader.attach(target, true, promise);
        };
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
    const upload = async() => {
        const file = await requestFile('image/x-png,image/png,image/jpeg');
        if (!file || disposed)
            return;
        let uploadFile = file;
        if (uploadFile.name.endsWith('.png')) {
            const img = document.createElement('img');
            const url = URL.createObjectURL(uploadFile);
            try {
                await renderImageFromUrlPromise(img, url, false);
                const mimeType = 'image/jpeg';
                const { blob } = await scaleMediaElement({ media: img, size: new MediaSize(img.naturalWidth, img.naturalHeight), mimeType });
                uploadFile = new File([blob], uploadFile.name.replace(/\.png$/, '.jpg'), { type: mimeType });
            }
            finally {
                clearMediaElementSource(img);
                URL.revokeObjectURL(url);
            }
        }
        const abortController = new AbortController();
        let previewContainer;
        let previewKey;
        const deferred = deferredPromise();
        const releaseUploadPreview = (slug) => {
            ChatBackgroundStore.deleteBackgroundUrlFromCache({ slug });
        };
        const uploadPromise = backend.themes.uploadWallpaper({
            file: uploadFile,
            signal: abortController.signal,
            onPrepared: async(wallPaper) => {
                const uploadDoc = wallPaper.document;
                if (uploadDoc) {
                    const cacheContext = await host.caches.getThumbContext(uploadDoc);
                    ChatBackgroundStore.setBackgroundUrlToCache({
                        slug: wallPaper.slug,
                        url: cacheContext.url
                    });
                }
                previewKey = getWallPaperKey(wallPaper);
                const result = await addWallPaper(wallPaper, false);
                if (!result || disposed) {
                    abortController.abort();
                    releaseUploadPreview(wallPaper.slug);
                    return;
                }
                previewContainer = result.container;
                clicked.add(previewKey);
                const releasePreview = () => releaseUploadPreview(wallPaper.slug);
                deferred.then(releasePreview, releasePreview);
                const preloader = new ProgressivePreloader({ isUpload: true, cancelable: true, tryAgainOnFail: false });
                preloader.attach(previewContainer, false, deferred);
            }
        });
        const uploadDeferred = appDownloadManager.getNewDeferredForUpload(uploadFile.name, uploadPromise);
        deferred.addNotifyListener = uploadDeferred.addNotifyListener.bind(uploadDeferred);
        deferred.cancel = () => {
            abortController.abort();
            uploadDeferred.cancel?.();
        };
        uploadDeferred.then((uploadedWallPaper) => {
            if (previewContainer) {
                clicked.delete(previewKey);
                elementsByKey.delete(previewKey);
                wallPapersByElement.set(previewContainer, uploadedWallPaper);
                elementsByKey.set(getWallPaperKey(uploadedWallPaper), previewContainer);
            }
            void setBackgroundDocument(uploadedWallPaper).then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred));
        }, deferred.reject.bind(deferred));
        deferred.catch(() => previewContainer?.remove());
    };
    const reset = () => {
        void theme.resetActiveTheme().then(() => emitState());
    };
    const setBlur = async(blur) => {
        var _b, _c;
        const activeWallPaper = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        if (!activeWallPaper || backend.model.wallpaper.kind(activeWallPaper) === WallpaperKind.SOLID || backend.model.wallpaper.isPattern(activeWallPaper))
            return;
        await changeWallPaperBlur(activeWallPaper, blur);
        emitState();
        setTimeout(() => {
            if (disposed)
                return;
            const active = grid.querySelector('.active');
            if (!active)
                return;
            const wallpaper = wallPapersByElement.get(active);
            if (!wallpaper || backend.model.wallpaper.kind(wallpaper) === WallpaperKind.SOLID || backend.model.wallpaper.isPattern(wallpaper))
                return;
            void setBackgroundDocument(wallpaper);
        }, 100);
    };
    const mount = () => {
        if (mounted || disposed)
            return;
        mounted = true;
        tab.container.classList.add('background-container', 'background-image-container');
        listenerSetter.add(grid)('click', onGridClick);
        listenerSetter.own(host.events.on(HOST_EVENTS.BACKGROUND_CHANGE, setActive));
        emitState();
        if (ChatBackgroundStore.cachedWallPapers)
            buildGrid(ChatBackgroundStore.cachedWallPapers);
        void backend.themes.getWallpapers().then((wallPapers) => {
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
            wallPaper = blendWallpaperForTinted(wallPaper, backend.model.wallpaper.themeSettings(settings)?.accentColor);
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
        listenerSetter.own(host.events.on(HOST_EVENTS.BACKGROUND_CHANGE, setActive));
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
