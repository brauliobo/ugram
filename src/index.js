/* @refresh reload */
// must run before any other module — under the preview flag the first swaps
// every DOM timer for worker-driven ones (hidden tabs throttle/freeze timers)
// and spoofs visibility, the second swaps requestAnimationFrame for a timer so
// a non-painting tab still boots
import '@helpers/dom/previewUnfreeze';
import '@helpers/dom/previewRaf';
import App from '@config/app';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import { IS_STICKY_INPUT_BUGGED } from '@helpers/dom/fixSafariStickyInputFocusing';
import loadFonts from '@helpers/dom/loadFonts';
import IS_EMOJI_SUPPORTED from '@environment/emojiSupport';
import { IS_ANDROID, IS_APPLE, IS_APPLE_MOBILE, IS_FIREFOX, IS_MOBILE, IS_SAFARI } from '@environment/userAgent';
import '@/materialize.scss';
import '@/scss/style.scss';
import pause from '@helpers/schedulers/pause';
import setWorkerProxy from '@helpers/setWorkerProxy';
import toggleAttributePolyfill from '@helpers/dom/toggleAttributePolyfill';
import rootScope from '@lib/rootScope';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import I18n, { checkLangPackForUpdates, i18n } from '@lib/langPack';
import '@helpers/peerIdPolyfill';
import '@lib/polyfill';
import {getLocalCacheDb} from '@/ugram/storage/localCacheDb';
import {setLocalCacheWorkerProvider} from '@/ugram/storage/localCacheWorkerClient';
import {telegramRecordCodec} from '@/backends/telegram/storage/recordCodec';
import '@lib/debug/mountLogExport'; // main-thread-only: wires window.downloadLogs / collectLogs
import '@lib/debug/memoryReport'; // main-thread-only: wires window.memoryReport
import apiManagerProxy from '@lib/apiManagerProxy';
import themeController from '@helpers/themeController';
import overlayCounter from '@helpers/overlayCounter';
import { getAppWindow, onAppWindowChange } from '@helpers/appWindow';
import singleInstance from '@lib/singleInstance';
import { parseUriParamsLine } from '@helpers/string/parseUriParams';
import Modes from '@config/modes';
import { IS_BETA } from '@config/debug';
import IS_INSTALL_PROMPT_SUPPORTED from '@environment/installPrompt';
import cacheInstallPrompt from '@helpers/dom/installPrompt';
import { fillLocalizedDates } from '@helpers/date';
import { nextRandomUint } from '@helpers/random';
import { IS_OVERLAY_SCROLL_SUPPORTED, USE_CUSTOM_SCROLL, USE_NATIVE_SCROLL, subscribeOverlayScrollSupport } from '@environment/overlayScrollSupport';
import IMAGE_MIME_TYPES_SUPPORTED, { IMAGE_MIME_TYPES_SUPPORTED_PROMISE } from '@environment/imageMimeTypesSupport';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import { doubleRaf, scheduleIdle } from '@helpers/schedulers';
import { getCurrentAccount } from '@lib/accounts/getCurrentAccount';
{
  const initialAccount = getCurrentAccount();
  getLocalCacheDb(initialAccount, {codec: telegramRecordCodec});
  setLocalCacheWorkerProvider(initialAccount, 'telegram');
}
import AccountController from '@lib/accounts/accountController';
import { changeAccount } from '@lib/accounts/changeAccount';
import { MAX_ACCOUNTS_FREE, MAX_ACCOUNTS_PREMIUM } from '@lib/accounts/constants';
import sessionStorage from '@lib/sessionStorage';
import replaceChildrenPolyfill from '@helpers/dom/replaceChildrenPolyfill';
import listenForWindowPrint from '@helpers/dom/windowPrint';
import cancelImageEvents from '@helpers/dom/cancelImageEvents';
import PopupElement from '@components/popups';
import PasscodeLockScreenController from '@components/passcodeLock/passcodeLockScreenController';
PasscodeLockScreenController;
import commonStateStorage from '@lib/commonStateStorage';
import {appSettingsSource, hydrateAppSettingsExternal} from '@stores/appSettings';
import { isUserCollapsedLeft } from '@helpers/updateColumnWidths';
import { useMediaSizes } from '@helpers/mediaSizes';
import useHasFoldersSidebar, {useIsSidebarCollapsed} from '@stores/foldersSidebar';
import appNavigationController from '@components/appNavigationController';
import { preventCrossTabDynamicImportDeadlock } from '@helpers/preventDeadlock';
import appChatBackground from '@components/chat/bubbles/chatBackground';
import { applyUgramUx } from '@/ugram/ux';
import { applyInterfaceAppearance, applyInterfaceAppearanceFromHint, installInterfaceScaleShortcuts } from '@helpers/interfaceAppearance';
import { installUgramE2E } from '@/ugram/e2eApi';
import {isAndroidHost} from '@/ugram/platform/adapters/androidAdapter';
import {
  clearColdStartSnapshot,
  dismissColdStartSnapshot,
  installColdStartSnapshotPersistence,
  notifyColdSplashReady,
  syncPasscodeThemeHint
} from '@/ugram/coldStartSnapshot';
import {mountColdStartVaporUpdater} from '@/ugram/coldStartVaporHost';
import { initUgramDevChannel } from '@/ugram/devChannel';
import { requestPersistentStorage } from '@/ugram/platform/persistStorage';
import { toastNew } from '@components/toast';
import { mountVueCoexistenceSmoke } from '@/vue/devSmoke';
import {installIdleSuspension} from '@helpers/idleSuspension';
import installElectronWindowShell from '@helpers/electronWindowShell';
import {applyPopoutLayoutClass, getPopoutParams} from '@lib/popoutBridge';
import '@components/popups/instanceDeactivated.scss';
import backend, {registerProvider} from '@backend';
import {createTelegramProvider} from '@/backends/telegram/index';
import {AuthStateKind, SearchFilterKind} from '@backend/model';
import {registerUiPorts} from '@/ui/registerUiPorts';

registerProvider(createTelegramProvider(), {activate: true});
registerUiPorts();
// import commonStateStorage from '@lib/commonStateStorage';
// import { STATE_INIT } from '@config/state';
// if(DEBUG) {
//   (async() => {
//     const {attachDevtoolsOverlay} = await import('@solid-devtools/overlay');
//     attachDevtoolsOverlay();
//   })();
// }
IMAGE_MIME_TYPES_SUPPORTED_PROMISE.then((mimeTypes) => {
    mimeTypes.forEach((mimeType) => {
        IMAGE_MIME_TYPES_SUPPORTED.add(mimeType);
        MEDIA_MIME_TYPES_SUPPORTED.add(mimeType);
    });
    console.log('Supported image mime types', IMAGE_MIME_TYPES_SUPPORTED);
    apiManagerProxy.sendEnvironment();
});
// * Randomly choose a version if user came from a search engine
function randomlyChooseVersionFromSearch() {
    try {
        if (App.isMainDomain &&
            document.referrer &&
            /(^|\.)(google|bing|duckduckgo|ya|yandex)\./i.test(new URL(document.referrer).host)) {
            const version = localStorage.getItem('kz_version');
            if (version === 'Z' || nextRandomUint(8) > 127) {
                localStorage.setItem('kz_version', 'Z');
                appNavigationController.navigateToUrl('https://web.telegram.org/a/');
            }
            else {
                localStorage.setItem('kz_version', 'K');
            }
        }
    }
    catch (err) { }
}
async function checkLastActiveAccountFromTMe() {
    try {
        if (App.isMainDomain &&
            document.referrer &&
            /^(t|telegram)\.me/i.test(new URL(document.referrer).host)) {
            const [totalAccounts, { accountNumber }] = await Promise.all([
                AccountController.getUnencryptedTotalAccounts(),
                sessionStorage.get('xt_instance')
            ]);
            if (accountNumber <= totalAccounts && accountNumber !== getCurrentAccount()) {
                changeAccount(accountNumber, false, true);
            }
        }
    }
    catch (err) { }
}
function setManifest() {
    const manifest = document.getElementById('manifest');
    if (manifest)
        manifest.href = `site${IS_APPLE && !IS_APPLE_MOBILE ? '_apple' : ''}.webmanifest?v=p9R6mT3xKv`;
}
function setViewportHeightListeners() {
    // We listen to the resize event (https://css-tricks.com/the-trick-to-viewport-units-on-mobile/)
    const w = window.visualViewport || window; // * handle iOS keyboard
    let setViewportVH = false /* , hasFocus = false */;
    let lastVH;
    const setVH = () => {
        let vh = (setViewportVH && !overlayCounter.isOverlayActive ? w.height || w.innerHeight : getAppWindow().innerHeight) * 0.01;
        vh = +vh.toFixed(2);
        if (lastVH === vh) {
            return;
        }
        else if (IS_TOUCH_SUPPORTED && lastVH < vh && (vh - lastVH) > 1) {
            blurActiveElement(); // (Android) fix blurring inputs when keyboard is being closed (e.g. closing keyboard by back arrow and touching a bubble)
        }
        lastVH = vh;
        // const vh = document.documentElement.scrollHeight * 0.01;
        document.documentElement.style.setProperty('--vh', `${vh}px`);
        // console.log('setVH', vh, setViewportVH ? w : window);
        /* if(setViewportVH && userAgent.isSafari && touchSupport.isTouchSupported && document.activeElement && (document.activeElement as HTMLElement).blur) {
          const rect = document.activeElement.getBoundingClientRect();
          if(rect.top < 0 || rect.bottom >= (w as any).height) {
            fastSmoothScroll(findUpClassName(document.activeElement, 'scrollable-y') || window as any, document.activeElement as HTMLElement, 'center', 4, undefined, FocusDirection.Static);
          }
        } */
    };
    // Bind the --vh resize listener to the active app window, re-binding when the client moves into /
    // out of the Document PiP window so --vh tracks whichever viewport the app is rendered in.
    let vhWindow;
    const bindVH = (win) => {
        vhWindow === null || vhWindow === void 0 ? void 0 : vhWindow.removeEventListener('resize', setVH);
        vhWindow = win;
        win.addEventListener('resize', setVH);
        setVH();
    };
    bindVH(getAppWindow());
    onAppWindowChange((win) => bindVH(win));
    if (IS_STICKY_INPUT_BUGGED) {
        const toggleResizeMode = () => {
            setViewportVH = tabId === 1 && IS_STICKY_INPUT_BUGGED && !overlayCounter.isOverlayActive;
            setVH();
            if (w !== window) {
                if (setViewportVH) {
                    window.removeEventListener('resize', setVH);
                    w.addEventListener('resize', setVH);
                }
                else {
                    w.removeEventListener('resize', setVH);
                    window.addEventListener('resize', setVH);
                }
            }
        };
        let tabId;
        window.onImTabChange = (id) => {
            const wasTabId = tabId !== undefined;
            tabId = id;
            if (wasTabId || tabId === 1) {
                toggleResizeMode();
            }
        };
        overlayCounter.addEventListener('change', () => {
            toggleResizeMode();
        });
    }
}
function setSidebarLeftWidth() {
    // updateColumnWidths owns the loaded preference and the CSS vars; we
    // mirror the EFFECTIVE collapsed state onto:
    //   • the SolidJS signal (consumed by pendingSuggestion etc.)
    //   • the #column-left.is-collapsed class
    //
    // "Effective" = persisted preference AND not on handheld. At handheld
    // the layout is single-column, so the bar must render expanded —
    // `.is-collapsed .item-main` would otherwise clamp the inner slider to
    // --default-column-width and leave a gap on the right edge of the
    // column, and pendingSuggestion would fall back to its icon-only mode.
    //
    // 601-925px (floating range) keeps the class on intentionally — the
    // drawer's SCSS expects it and pendingSuggestion's icon-only variant
    // fits the 360-wide drawer. The wider `isCollapsed()` getter still
    // returns false there for its own layout decisions inside sidebarLeft.
    //
    // The subscriptions react to viewport changes; the drag handler in
    // sidebarLeft pushes preference changes into the signal and class
    // directly (drag only happens off-handheld, so its raw value is
    // already the effective one).
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useIsSidebarCollapsed();
    const sizes = useMediaSizes();
    const updateSidebarCollapsed = () => {
        setIsSidebarCollapsed(isUserCollapsedLeft() && !sizes.isMobile);
    };
    updateSidebarCollapsed();
    sizes.addEventListener('resize', updateSidebarCollapsed);
    const updateSidebarCollapsedClass = () => {
        const el = document.getElementById('column-left');
        if (el)
            el.classList.toggle('is-collapsed', isSidebarCollapsed());
    };
    updateSidebarCollapsedClass();
    isSidebarCollapsed.subscribe(updateSidebarCollapsedClass);
}
function setRootClasses() {
    const add = [];
    if (IS_EMOJI_SUPPORTED) {
        add.push('native-emoji');
    }
    if (USE_NATIVE_SCROLL) {
        add.push('native-scroll');
    }
    else {
        const updateScrollClasses = () => {
            const root = document.documentElement;
            if (IS_OVERLAY_SCROLL_SUPPORTED()) {
                root.classList.add('overlay-scroll');
                root.classList.remove('custom-scroll');
            }
            else if (USE_CUSTOM_SCROLL()) {
                root.classList.remove('overlay-scroll');
                root.classList.add('custom-scroll');
            }
        };
        updateScrollClasses();
        subscribeOverlayScrollSupport(updateScrollClasses);
    }
    // root.style.setProperty('--quote-icon', `"${getIconContent('quote')}"`);
    if (IS_FIREFOX) {
        add.push('is-firefox', 'no-backdrop');
    }
    if (IS_MOBILE) {
        add.push('is-mobile');
    }
    if (IS_APPLE) {
        if (IS_SAFARI) {
            add.push('is-safari');
        }
        // root.classList.add('emoji-supported');
        if (IS_APPLE_MOBILE) {
            add.push('is-ios');
        }
        else {
            add.push('is-mac');
        }
    }
    else if (IS_ANDROID) {
        add.push('is-android');
        // force losing focus on input blur
        // focusin and focusout are not working on mobile
        // const onInResize = () => {
        //   hasFocus = true;
        //   window.addEventListener('resize', onOutResize, {once: true});
        // };
        // const onOutResize = () => {
        //   hasFocus = false;
        //   blurActiveElement();
        // };
        // let hasFocus = false;
        // document.addEventListener('touchend', (e) => {
        //   const input = (e.target as HTMLElement).closest('[contenteditable="true"], input');
        //   if(!input) {
        //     return;
        //   }
        //   if(document.activeElement !== input && !hasFocus) {
        //     console.log('input click', e, document.activeElement, input, input.matches(':focus'));
        //     window.addEventListener('resize', onInResize, {once: true});
        //   }
        // });
    }
    if (!IS_TOUCH_SUPPORTED) {
        add.push('no-touch');
    }
    else {
        add.push('is-touch');
        /* document.addEventListener('touchmove', (event: any) => {
          event = event.originalEvent || event;
          if(event.scale && event.scale !== 1) {
            event.preventDefault();
          }
        }, {capture: true, passive: false}); */
    }
    document.documentElement.classList.add(...add);
}
function setUgramUxRoot() {
    applyUgramUx(appSettingsSource.get().ugram);
    applyInterfaceAppearanceFromHint();
    appSettingsSource.subscribe(({settings}) => {
        applyUgramUx(settings.ugram);
        applyInterfaceAppearance(settings);
    });
    installInterfaceScaleShortcuts({
        getSettings: () => appSettingsSource.get(),
        setScale: ({defaultInterfaceScale, interfaceScale}) => {
            void appSettingsSource.set('defaultInterfaceScale', defaultInterfaceScale);
            void appSettingsSource.set('interfaceScale', interfaceScale);
        }
    });
}
function onInstanceDeactivated(reason) {
    const onVersionClick = () => {
        appNavigationController.reload();
    };
    const onTabsClick = () => {
        document.body.classList.add('deactivated-backwards');
        if (reason === 'otherClient') {
            singleInstance.onMyClient();
        }
        else {
            singleInstance.activateInstance();
        }
        setTimeout(() => {
            document.body.classList.remove('deactivated', 'deactivated-backwards');
        }, 333);
    };
    const onOtherClientClick = onTabsClick;
    const map = {
        version: {
            title: 'Deactivated.Version.Title',
            subtitle: 'Deactivated.Version.Subtitle',
            onClick: onVersionClick
        },
        tabs: {
            title: 'Deactivated.Title',
            subtitle: 'Deactivated.Subtitle',
            onClick: onTabsClick
        },
        otherClient: {
            title: 'Deactivated.OtherClient.Title',
            subtitle: 'Deactivated.OtherClient.Subtitle',
            onClick: onOtherClientClick
        }
    };
    const isUpdated = reason === 'version';
    const popup = PopupElement.createPopup(PopupElement, 'popup-instance-deactivated', { overlayClosable: true });
    const c = document.createElement('div');
    c.classList.add('instance-deactivated-container');
    popup.container.replaceWith(c);
    const header = document.createElement('div');
    header.classList.add('header');
    header.append(i18n(map[reason].title));
    const subtitle = document.createElement('div');
    subtitle.classList.add('subtitle');
    subtitle.append(i18n(map[reason].subtitle));
    c.append(header, subtitle);
    document.body.classList.add('deactivated');
    popup.addEventListener('close', map[reason].onClick);
    popup.show();
}
;
const TIME_LABEL = 'Elapsed time since unlocked';
function setDocumentLangPackProperties(langPack) {
    if (langPack.lang_code === 'ar' || langPack.lang_code === 'fa' && IS_BETA && false) {
        document.documentElement.classList.add('is-rtl');
        document.documentElement.dir = 'rtl';
        document.documentElement.lang = langPack.lang_code;
        I18n.setRTL(true);
    }
    else {
        document.documentElement.dir = 'ltr';
    }
}
window['showIconLibrary'] = async () => {
    const { showIconLibrary } = await import('./components/iconLibrary/trigger');
    showIconLibrary();
};
/* false &&  */ document.addEventListener('DOMContentLoaded', async () => {
    var _a;
    const perf = performance.now();
    // If preloaded static cached HTML (`#ugram-cold-shell`) is active, yield one paint
    // frame first so Frame 1 commits immediately, then hand off incrementally to Pure
    // Vue Vapor so IndexedDB/MTProto updates patch rows live while `bootstrapIm` loads.
    if(document.getElementById('ugram-cold-shell')) {
        await new Promise((resolve) => {
            const fallbackTimer = setTimeout(resolve, 32);
            if(typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => {
                    clearTimeout(fallbackTimer);
                    resolve();
                });
            }
        });
        try {
            mountColdStartVaporUpdater({accountNumber: getCurrentAccount()});
        } catch(_err) {}
    }
    void mountVueCoexistenceSmoke();
    randomlyChooseVersionFromSearch();
    setSidebarLeftWidth();
    toggleAttributePolyfill();
    replaceChildrenPolyfill();
    setManifest();
    setViewportHeightListeners();
    setWorkerProxy; // * just to import
    listenForWindowPrint();
    cancelImageEvents();
    setRootClasses();
    applyPopoutLayoutClass();
    setUgramUxRoot();
    installIdleSuspension();
    installElectronWindowShell();
    let multiModalInited = false;
    let multiModalPromise;
    const ensureMultiModalShell = () => {
        if(multiModalInited) {
            return multiModalPromise;
        }
        multiModalInited = true;
        multiModalPromise = import('@/ugram/multimodal/shellBar')
            .then(({initMultiModalShell}) => initMultiModalShell())
            .catch(() => {});
        return multiModalPromise;
    };
    if(isAndroidHost()) {
        // On Android the workspace bar is native; defer Vue shell mount until after
        // Telegram paints, while keeping Automations button & Share intents instant.
        window.__ugramToggleBridgeDrawer = (force) => {
            void ensureMultiModalShell()?.then(() => {
                window.__ugramToggleBridgeDrawer?.(force);
            });
        };
        window.__ugramReceiveAndroidShare = (payload) => {
            void ensureMultiModalShell()?.then(() => {
                window.__ugramReceiveAndroidShare?.(payload);
            });
        };
    } else {
        void ensureMultiModalShell();
    }
    if (import.meta.env.DEV) {
        installUgramE2E();
        initUgramDevChannel();
    }
    await checkLastActiveAccountFromTMe();
    if (IS_INSTALL_PROMPT_SUPPORTED) {
        cacheInstallPrompt();
    }
    // Speculatively start loading/parsing the IM bundle at t=0 for signed-in users
    // so it overlaps with passcode check, IndexedDB state load, and worker boot.
    let bootstrapImImportPromise;
    try {
        if(localStorage.getItem('account1') || localStorage.getItem('user_auth')) {
            bootstrapImImportPromise = import('./pages/bootstrapIm');
        }
    } catch(_err) {}
    // Make sure this is before checking if the app is locked.
    // If this value is cached, and a different tab locks/unlocks, we'll see the wrong state of the app.
    await preventCrossTabDynamicImportDeadlock();
    await PasscodeLockScreenController.waitForUnlock(async () => {
        dismissColdStartSnapshot({restoreAuthState: true});
        notifyColdSplashReady();
        syncPasscodeThemeHint(true);
        const settings = await commonStateStorage.get('settings');
        settings && hydrateAppSettingsExternal(settings);
        themeController.setThemeListener();
        appChatBackground.attach();
        appChatBackground.setBackground({ transition: 'instant' });
        const langPack = await I18n.getCacheLangPackAndApply();
        setDocumentLangPackProperties(langPack);
        if (IS_BETA)
            import('./pages/bootstrapIm'); // cache it
        // const settings = await commonStateStorage.get('settings');
        // const timeFormat =
        // I18n.setTimeFormat(settings?.timeFormat || STATE_INIT.settings?.timeFormat);
    });
    console.time(TIME_LABEL);
    // * (1) load active account state immediately (accounts 2..4 finish in background)
    // * (2) check app version & apply cached langPack in parallel
    // * (3) dispatch active account state to worker without blocking cached UI boot
    // * (4) exit if deactivated by version
    const {accountNumber: currentAccountNumber, stateResult} = await apiManagerProxy.loadCurrentAccountState();
    // Ensure IM bundle pre-import is kicked off as soon as signed-in state is confirmed.
    if(!bootstrapImImportPromise && backend.model.auth.stateKind(stateResult?.state?.authState) === AuthStateKind.SIGNED_IN) {
        bootstrapImImportPromise = import('./pages/bootstrapIm');
    }
    console.timeLog(TIME_LABEL, 'active state loaded');
    singleInstance.addEventListener('deactivated', onInstanceDeactivated);
    const [, langPack] = await Promise.all([
        singleInstance.start(),
        I18n.getCacheLangPackAndApply()
    ]);
    console.timeLog(TIME_LABEL, 'singleInstance + langPack ready');
    if (singleInstance.deactivatedReason) {
        onInstanceDeactivated(singleInstance.deactivatedReason);
    }
    const canBootWorker = singleInstance.deactivatedReason !== 'version';
    if (!canBootWorker) {
        return;
    }
    // Fire active account state immediately to the worker and let accounts 2..4
    // follow in the background — do not block first paint on worker ACK.
    void apiManagerProxy.sendAccountState(currentAccountNumber, stateResult);
    void apiManagerProxy.loadAllStates().then((allStates) => {
        void apiManagerProxy.sendAllStates(allStates, currentAccountNumber);
    }).catch(() => {});
    const setUnreadMessagesText = () => {
        const text = I18n.format('UnreadMessages', true);
        document.documentElement.style.setProperty('--unread-messages-text', `"${text}"`);
    };
    const onLanguageApply = () => {
        fillLocalizedDates();
        setUnreadMessagesText();
    };
    const appSettings = appSettingsSource.get();
    I18n.setTimeFormat(appSettings.timeFormat);
    onLanguageApply();
    rootScope.addEventListener('language_apply', onLanguageApply);
    apiManagerProxy.onLanguageChange(I18n.getLastRequestedLangCode());
    const [, setHasFoldersSidebar] = useHasFoldersSidebar();
    setHasFoldersSidebar(!!appSettings.tabsInSidebar);
    backend.session.getPremium().then((isPremium) => {
        rootScope.premium = isPremium;
    });
    themeController.setThemeListener();
    requestPersistentStorage().then((result) => {
        if (result.newlyGranted) {
            toastNew({ langPackKey: 'Ugram.Storage.Persisted' });
        }
    }).catch(() => { });
    // * fetch lang pack updates
    if ((langPack.localVersion !== App.langPackLocalVersion || true) && IS_BETA) {
        I18n.getLangPackAndApply(langPack.lang_code);
    }
    else {
        checkLangPackForUpdates();
    }
    // * handle multi-tab language change (will occur extra time in the original tab though)
    rootScope.addEventListener('language_change', (langCode) => {
        I18n.getLangPackAndApply(langCode);
    });
    console.log('got state, time:', performance.now() - perf);
    appChatBackground.attach();
    appChatBackground.setBackground({ transition: 'instant' });
    setDocumentLangPackProperties(langPack);
    let authState = stateResult.state.authState;
    const hash = location.hash;
    const splitted = hash.split('?');
    const params = parseUriParamsLine((_a = splitted[1]) !== null && _a !== void 0 ? _a : splitted[0].slice(1));
    if (params.tgWebAuthToken && backend.model.auth.stateKind(authState) !== AuthStateKind.SIGNED_IN) {
        const data = {
            token: params.tgWebAuthToken,
            dcId: +params.tgWebAuthDcId,
            userId: params.tgWebAuthUserId.toUserId(),
            isTest: params.tgWebAuthTest !== undefined && !!+params.tgWebAuthTest,
            tgAddr: params.tgaddr
        };
        if (data.isTest !== Modes.test) {
            const url = new URL(location.href);
            if (+params.tgWebAuthTest) {
                url.searchParams.set('test', '1');
            }
            else {
                url.searchParams.delete('test');
            }
            appNavigationController.navigateToUrl(url.toString());
            return;
        }
        backend.settings.pushToState('authState', authState = backend.model.auth.createState(AuthStateKind.SIGN_IMPORT, { data }));
    }
    if (params.tgWebAuthToken) {
        appNavigationController.overrideHash(params.tgaddr ? '#?tgaddr=' + encodeURIComponent(params.tgaddr) : '');
    }
    if (backend.model.auth.stateKind(authState) !== AuthStateKind.SIGNED_IN /*  || 1 === 1 */) {
        dismissColdStartSnapshot({restoreAuthState: true});
        clearColdStartSnapshot();
        console.log('Will mount auth page:', authState._, Date.now() / 1000);
        (async () => {
            const totalAccounts = await AccountController.getTotalAccounts();
            const hasSomeonePremium = await apiManagerProxy.hasSomeonePremium();
            const maxAccountNumber = hasSomeonePremium ? MAX_ACCOUNTS_PREMIUM : MAX_ACCOUNTS_FREE;
            const currentAccount = getCurrentAccount();
            if (currentAccount > Math.min(maxAccountNumber, totalAccounts + 1)) {
                changeAccount(1);
            }
        })();
        try {
            await Promise.all([
                import('./lib/telegramMeWebManager'),
                import('./lib/webPushApiManager')
            ]).then(([meModule, pushModule]) => {
                meModule.default.setAuthorized(false);
                pushModule.default.unsubscribe();
            });
        }
        catch (err) {
        }
        const { mountAuthFlow } = await import('./pages/mountAuthFlow');
        mountAuthFlow(authState);
        notifyColdSplashReady();
    }
    else {
        installColdStartSnapshotPersistence();
        console.log('Will mount IM page:', Date.now() / 1000);
        const fontsPromise = loadFonts();
        const [{ bootstrapIm }, shouldAnimate] = await Promise.all([
            bootstrapImImportPromise || import('./pages/bootstrapIm'),
            sessionStorage.get('should_animate_main')
        ]);
        const pageChatsEl = document.getElementById('page-chats');
        if (shouldAnimate) {
            await sessionStorage.delete('should_animate_main');
            pageChatsEl.classList.add('main-screen-enter');
            await bootstrapIm();
            console.timeLog(TIME_LABEL, 'await bootstrapIm()');
            await fontsPromise;
            console.timeLog(TIME_LABEL, 'await fontsPromise');
            await doubleRaf();
            pageChatsEl.classList.add('main-screen-entering');
            await pause(200);
            pageChatsEl.classList.remove('main-screen-enter', 'main-screen-entering');
        }
        else {
            await bootstrapIm();
        }
        notifyColdSplashReady();
        if(isAndroidHost() && !multiModalInited) {
            scheduleIdle(() => ensureMultiModalShell(), 1200);
        }
        void routePopoutTarget();
    }
});

async function routePopoutTarget() {
    const popout = getPopoutParams();
    if(!popout?.peerId) {
        return;
    }
    const peerId = popout.peerId.toPeerId();
    const {default: appImManager} = await import('@lib/appImManager');
    if(popout.kind === 'chat') {
        await appImManager.setInnerPeer({
            peerId,
            threadId: popout.threadId
        });
        return;
    }
    if(popout.kind === 'media' && popout.mid) {
        await appImManager.setInnerPeer({
            peerId,
            lastMsgId: popout.mid
        });
        const message = await backend.messages.getMessageByPeer(peerId, popout.mid)
            .catch(() => undefined);
        if(message?.media) {
            const {default: AppMediaViewer} = await import('@components/mediaViewer');
            new AppMediaViewer()
                .setSearchContext({
                    peerId,
                    inputFilter: backend.model.input.searchFilter(SearchFilterKind.PHOTO_VIDEO),
                    useSearch: true
                })
                .openMedia({
                    message,
                    fromRight: 0,
                    reverse: false
                });
        }
    }
}
