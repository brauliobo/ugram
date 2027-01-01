var _a;
import confirmationPopup, {ignoreConfirmationCancel} from '@components/confirmationPopup';
import {toastNew} from '@components/toast';
import appDownloadManager from '@lib/appDownloadManager';
import appImManager from '@lib/appImManager';
import host, {HOST_EVENTS} from '@/host';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import deferredPromise, {bindPromiseToDeferred} from '@helpers/cancellablePromise';
import { averageColor, averageColorFromCanvas } from '@helpers/averageColor';
import highlightingColor from '@helpers/highlightingColor';
import {getColorsFromWallPaper} from '@helpers/wallPaperColors';
import {hexaToRgba} from '@helpers/color';
import requestWallpaperFile from '@components/appearance/requestWallpaperFile';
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
    const download = doc ? appDownloadManager.downloadMediaURL({
        media: doc,
        queueId: appImManager.chat.bubbles?.lazyLoadQueue.queueId || 0
    }) : Promise.resolve();
    if(doc) {
        deferred.addNotifyListener = download.addNotifyListener.bind(download);
        deferred.cancel = download.cancel;
    }
    const apply = async(source) => {
        if(!middleware()) return;
        const url = doc && needBlur(wallPaper) ? await ChatBackgroundStore.blurWallPaperImage(source) : source;
        if(!middleware()) return;
        if(!themeSettings && themeController.getTheme().name === 'tinted') {
            const settings = themeController.getThemeSettings(themeController.getTheme());
            const accent = backend.model.wallpaper.themeSettings(settings).accentColor;
            wallPaper = backend.model.wallpaper.blendWallpaperForTinted(wallPaper, accent);
        }
        const colors = getColorsFromWallPaper(wallPaper);
        const {slug} = wallPaper;
        const [pixel] = await Promise.all([
            url && !colors ? averageColor(url) : averageColorFromCanvas(ChatBackgroundGradientRenderer.create(colors).canvas),
            ChatBackgroundStore.saveWallPaperToCache(slug, url)
        ]);
        if(!middleware()) return;
        const hsla = highlightingColor(Array.from(pixel));
        if(themeSettings) {
            themeSettings.wallpaper = wallPaper;
            themeSettings.highlightingColor = hsla;
        } else {
            await themeController.setWallpaperForCurrentTheme(wallPaper, hsla);
        }
        await appImManager.applyCurrentTheme({slug, backgroundUrl: url, broadcastEvent: true});
    };
    bindPromiseToDeferred(download.then(apply), deferred);
    return deferred;
};
export function createChatBackgroundController({tab, grid, onStateChange, settingsAdapter = createAppSettingsContract(), theme = themeController}) {
    const wallPapersByElement = new Map();
    const elementsByKey = new Map();
    const clicked = new Set();
    const gridListeners = new ListenerSetter();
    const previewDisposers = [];
    const lazyLoadQueue = new LazyLoadQueue();
    const listenerSetter = new ListenerSetter();
    let pending;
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
            pending: !!pending,
            canSave: !!wallPaper && (elementsByKey.has(getWallPaperKey(wallPaper)) || isColorWallPaper(wallPaper)),
            blurChecked: needBlur(wallPaper, false),
            blurDisabled: !!pending || !wallPaper || backend.model.wallpaper.kind(wallPaper) === WallpaperKind.SOLID || backend.model.wallpaper.isPattern(wallPaper)
        });
    };
    const setBackgroundDocument = async(wallPaper, themeSettings, blur) => {
        var _b;
        const state = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        if (state && backend.model.wallpaper.kind(state) !== WallpaperKind.SOLID) {
            wallPaper = backend.model.wallpaper.withBlur(wallPaper, blur ?? needBlur(state, false));
        }
        await backend.themes.installWallpaper(wallPaper);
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
        if(disposed) return;
        previewDisposers.splice(0).forEach((dispose) => dispose());
        lazyLoadQueue.clear();
        gridListeners.removeAll();
        grid.replaceChildren();
        clicked.clear();
        wallPapersByElement.clear();
        elementsByKey.clear();
        ChatBackgroundStore.cachedWallPapers = wallPapers;
        wallPapers.forEach((wallPaper) => addWallPaper(wallPaper));
        loaded = true;
        setActive();
    };
    const run = (action) => {
        const request = (pending || Promise.resolve()).then(action).catch(() => {
            toastNew({langPackKey: 'ChatAppearanceError'});
        }).finally(() => {
            if(pending === request) pending = undefined;
            if(!disposed) emitState();
        });
        pending = request;
        emitState();
        return request;
    };
    const reload = async() => buildGrid(await backend.themes.getWallpapers());
    const save = () => run(async() => {
        await backend.themes.setWallpaperSaved(getActiveThemeSettings().wallpaper, true);
        await reload();
        toastNew({langPackKey: 'WallpaperSaved'});
    });
    const sync = () => run(async() => {
        const papers = await backend.themes.getWallpapers();
        const files = papers.filter((paper) => backend.model.wallpaper.kind(paper) === WallpaperKind.FILE);
        const fresh = files.length ? await backend.themes.refreshWallpapers(files) : [];
        const colors = papers.filter((paper) => backend.model.wallpaper.kind(paper) === WallpaperKind.SOLID);
        buildGrid([...fresh, ...colors]);
        toastNew({langPackKey: 'WallpapersSynced'});
    });
    const resetAll = () => confirmationPopup({
        titleLangKey: 'ResetAllBackgrounds',
        descriptionLangKey: 'ResetAllBackgroundsAlert',
        button: {langKey: 'ResetAllBackgrounds', isDanger: true}
    }).then(() => run(async() => {
        await backend.themes.resetWallpapers();
        await theme.resetActiveTheme();
        await reload();
    }), ignoreConfirmationCancel);
    const onGridClick = (event) => {
        const target = findUpClassName(event.target, 'grid-item');
        if (!target)
            return;
        const wallPaper = wallPapersByElement.get(target);
        if (!wallPaper)
            return;
        if (backend.model.wallpaper.kind(wallPaper) === WallpaperKind.SOLID) {
            void run(() => setBackgroundDocument(wallPaper));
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
            await promise;
        };
        preloader.construct();
        attachClickEvent(target, (event) => {
            if (preloader.preloader.parentElement) {
                preloader.onClick(event);
                preloader.detach();
            }
            else {
                void run(load);
            }
        }, {listenerSetter: gridListeners});
        void run(load);
    };
    const upload = async() => {
        const uploadFile = await requestWallpaperFile();
        if(!uploadFile || disposed) return;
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
    const reset = () => run(() => theme.resetActiveTheme());
    const setBlur = async(blur) => {
        var _b, _c;
        const activeWallPaper = (_b = getActiveThemeSettings()) === null || _b === void 0 ? void 0 : _b.wallpaper;
        if (!activeWallPaper || backend.model.wallpaper.kind(activeWallPaper) === WallpaperKind.SOLID || backend.model.wallpaper.isPattern(activeWallPaper))
            return;
        await setBackgroundDocument(activeWallPaper, undefined, blur);
        emitState();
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
        void reload().catch(() => toastNew({langPackKey: 'ChatAppearanceError'}));
    };
    const dispose = () => {
        if (disposed)
            return;
        disposed = true;
        gridListeners.removeAll();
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
        save,
        sync,
        resetAll,
        setBlur: (blur) => run(() => setBlur(blur)),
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
            wallPaper = backend.model.wallpaper.blendWallpaperForTinted(wallPaper, backend.model.wallpaper.themeSettings(settings)?.accentColor);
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
