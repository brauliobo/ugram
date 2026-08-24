var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createSignal, Show } from 'solid-js';
import { hexToRgb, calculateLuminance, getTextColor, calculateOpacity, rgbaToRgb, rgbIntToHex, mixColors, rgbaToHexa } from '@helpers/color';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import ListenerSetter from '@helpers/listenerSetter';
import safeAssign from '@helpers/object/safeAssign';
import themeController from '@helpers/themeController';
import appImManager from '@lib/appImManager';
import { INTERNAL_LINK_TYPE } from '@lib/internalLink';
import internalLinkProcessor from '@lib/internalLinkProcessor';
import getAttachMenuBotIcon from '@appManagers/utils/attachMenuBots/getAttachMenuBotIcon';
import I18n from '@lib/langPack';
import wrapEmojiText, { EmojiTextTsx } from '@lib/richTextProcessor/wrapEmojiText';
import rootScope from '@lib/rootScope';
import ButtonTsx from '@components/buttonTsx';
import confirmationPopup from '@components/confirmationPopup';
import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import { showPickUser3Popup } from '@components/popups/pickUser';
import selectRequestPeers from '@components/popups/requestPeer';
import TelegramWebView from '@components/telegramWebView';
import wrapAttachBotIcon from '@components/wrappers/attachBotIcon';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import classNames from '@helpers/string/classNames';
import { render } from 'solid-js/web';
import { attachClassName } from '@helpers/solid/classname';
import PopupWebAppEmojiStatusAccess from '@components/popups/webAppEmojiStatusAccess';
import { toastNew } from '@components/toast';
import tsNow from '@helpers/tsNow';
import PopupPremium from '@components/popups/premium';
import PopupWebAppLocationAccess from '@components/popups/webAppLocationAccess';
import appSidebarRight from '@components/sidebarRight';
import { IS_SAFARI } from '@environment/userAgent';
import { Transition } from '@vendor/solid-transition-group';
import { PreloaderTsx } from '@components/putPreloader';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { createSvgFromBytes } from '@helpers/bytes/getPathFromBytes';
import clamp from '@helpers/number/clamp';
import PopupWebAppPreparedMessage from '@components/popups/webAppPreparedMessage';
import appDownloadManager from '@lib/appDownloadManager';
import IS_WEB_APP_BROWSER_SUPPORTED from '@environment/webAppBrowserSupport';
import { wrapAdaptiveCustomEmoji } from '@components/wrappers/customEmojiSimple';
import createMiddleware from '@helpers/solid/createMiddleware';
import { openBotPrivacyPolicy } from '@helpers/getBotPrivacyPolicy';
import canReportBot from '@appManagers/utils/bots/canReportBot';
import { showPeerReport } from '@components/popups/reportAd';
const SANDBOX_ATTRIBUTES = [
    'allow-scripts',
    'allow-same-origin',
    'allow-popups',
    'allow-forms',
    'allow-modals',
    'allow-storage-access-by-user-activation'
].join(' ');
const DEVICEMOTION_TIMEOUT = 500;
export default class WebApp {
    constructor(options) {
        this.onJoinChatWebViewDecision = (update) => {
            var _a;
            if (!((_a = this.joinChat) === null || _a === void 0 ? void 0 : _a.queryIds.some((queryId) => String(queryId) === String(update.query_id)))) {
                return;
            }
            if (this.joinChatDecisionHandled) {
                return;
            }
            if (update.result._ === 'joinChatBotResultWebView') {
                this.loadExternal(update.result.url);
                return;
            }
            this.joinChatDecisionHandled = true;
            this.forceHide();
        };
        this.showWebViewContent = () => {
            var _a;
            if (this.iconElement) {
                this.iconElement.style.opacity = '0';
            }
            const iframe = (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.iframe;
            if (!iframe) {
                return;
            }
            iframe.style.opacity = '1';
            iframe.classList.remove('disable-hover');
        };
        this.onBackClick = () => {
            this.telegramWebView.dispatchWebViewEvent('back_button_pressed', undefined);
            return false;
        };
        this.isConfirmationNeededOnClose = () => {
            if (!this.isCloseConfirmationNeeded) {
                return;
            }
            return confirmationPopup({
                descriptionLangKey: 'BotWebViewChangesMayNotBeSaved',
                button: {
                    isDanger: true,
                    langKey: 'BotWebViewCloseAnyway'
                }
            });
        };
        this.sendTheme = () => {
            this.telegramWebView.dispatchWebViewEvent('theme_changed', {
                theme_params: this.getThemeParams()
            });
        };
        this.setHeaderColor = (color = this.lastHeaderColor) => {
            this.lastHeaderColor = color;
            let backgroundColor;
            const hex = color.color;
            if (hex) {
                const rgb = hexToRgb(hex);
                const luminance = calculateLuminance(rgb);
                const textColor = getTextColor(luminance);
                const textOpacity = calculateOpacity(luminance, 2.5);
                const textRgbColor = rgbaToRgb([...textColor, textOpacity], rgb);
                // const borderColor = rgbaToRgb([...rgb, 1 - 0.08], rgb || rgbaToRgb([255, 255, 255, 0.08], rgb));
                backgroundColor = hex;
                this.title.style.color = `rgb(${textColor.join(',')})`;
                this.header.style.setProperty('--secondary-text-color', `rgb(${textRgbColor.join(', ')})`);
                this.header.style.setProperty('--light-secondary-text-color', `rgba(${textColor.join(', ')}, ${0.08})`);
                // this.header.style.setProperty('--border-color', `rgb(${borderColor.join(', ')})`);
                this.header.style.setProperty('--border-color', `rgba(${textColor.join(', ')}, ${0.08})`);
            }
            else {
                backgroundColor = this.getThemeParams()[color.color_key];
                this.title.style.color = '';
                this.header.style.removeProperty('--secondary-text-color');
                this.header.style.removeProperty('--light-secondary-text-color');
                this.header.style.removeProperty('--border-color');
            }
            this.header.style.backgroundColor = backgroundColor;
        };
        this.setBodyColor = (color) => {
            this.body.style.backgroundColor = color;
        };
        this.switchInlineQuery = (_a) => __awaiter(this, [_a], void 0, function* ({ query, chat_types }) {
            const user = yield this.managers.appUsersManager.getUser(this.webViewOptions.botId);
            if (user.bot_inline_placeholder === undefined) {
                return;
            }
            this.forceHide();
            const chat = appImManager.chat;
            let peerId = chat.peerId, threadId = chat.threadId;
            if (chat_types === null || chat_types === void 0 ? void 0 : chat_types.length) {
                const chosenPeerId = yield showPickUser3Popup(chat_types, ['send_inline']);
                if (peerId !== chosenPeerId) {
                    peerId = chosenPeerId;
                    threadId = undefined;
                    yield appImManager.setInnerPeer({ peerId });
                }
            }
            this.managers.appInlineBotsManager.switchInlineQuery(peerId, threadId, this.webViewOptions.botId, query);
        });
        this.setupBackButton = ({ is_visible }) => {
            this.onBackStatus(is_visible);
        };
        this.setupSettingsButton = ({ is_visible }) => {
            this.showSettingsButton = is_visible;
        };
        this.openPopup = (_a) => __awaiter(this, [_a], void 0, function* ({ title, message, buttons }) {
            const buttonLangPackKeysMap = {
                cancel: 'Cancel',
                close: 'Close',
                ok: 'OK'
            };
            let pressedButtonId;
            const popup = PopupElement.createPopup(PopupPeer, 'popup-confirmation', {
                title: title ? wrapEmojiText(title) : undefined,
                description: wrapEmojiText(message),
                buttons: buttons.map(({ type, text, id }) => {
                    const langPackKey = buttonLangPackKeysMap[type];
                    const button = {
                        langKey: langPackKey,
                        text: !langPackKey ? wrapEmojiText(text) : undefined,
                        isCancel: true,
                        isDanger: type === 'destructive',
                        callback: () => {
                            pressedButtonId = id;
                        }
                    };
                    return button;
                })
            });
            const promise = new Promise((resolve) => {
                popup.addEventListener('close', () => {
                    this.telegramWebView.dispatchWebViewEvent('popup_closed', Object.assign({}, (pressedButtonId !== undefined ? { button_id: pressedButtonId } : {})));
                    resolve();
                });
            });
            popup.show();
            return promise;
        });
        this.handleReadClipboard = (_a) => __awaiter(this, [_a], void 0, function* ({ req_id }) {
            const result = {
                req_id
            };
            if (this.attachMenuBot && !this.attachMenuBot.pFlags.inactive)
                try {
                    const permission = yield navigator.permissions.query({
                        // @ts-ignore
                        name: 'clipboard-read'
                    });
                    if (permission.state === 'granted') {
                        result.data = yield navigator.clipboard.readText();
                    }
                }
                catch (error) {
                    console.error('clipboard read error', error);
                }
            this.telegramWebView.dispatchWebViewEvent('clipboard_text_received', result);
        });
        this.handleHapticFeedback = (data) => {
            if (!navigator.vibrate) {
                return;
            }
            let pattern;
            switch (data.type) {
                case 'impact':
                    switch (data.impact_style) {
                        case 'light':
                            pattern = [60];
                            break;
                        case 'medium':
                            pattern = [70];
                            break;
                        case 'heavy':
                            pattern = [80];
                            break;
                        case 'rigid':
                            pattern = [50];
                            break;
                        case 'soft':
                            pattern = [55];
                            break;
                    }
                    break;
                case 'notification':
                    switch (data.notification_type) {
                        case 'error':
                            pattern = [40, 60, 40, 60, 65, 60, 40];
                            break;
                        case 'success':
                            pattern = [50, 60, 65];
                            break;
                        case 'warning':
                            pattern = [65, 60, 40];
                            break;
                    }
                case 'selection_change':
                    pattern = [30];
                    break;
            }
            if (pattern) {
                navigator.vibrate(pattern);
            }
        };
        this.handleSetEmojiStatus = this.debouncePopupMethod((data) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            const { telegramWebView, managers, webViewOptions } = this;
            const doc = yield managers.appEmojiManager.getCustomEmojiDocument(data.custom_emoji_id);
            if (!doc) {
                telegramWebView.dispatchWebViewEvent('emoji_status_failed', { error: 'SUGGESTED_EMOJI_INVALID' });
                return;
            }
            const duration = (_a = data.duration) !== null && _a !== void 0 ? _a : 0;
            const popup = PopupElement.createPopup(PopupWebAppEmojiStatusAccess, {
                botId: webViewOptions.botId.toPeerId(),
                sticker: doc,
                period: duration
            });
            popup.addEventListener('finish', (result) => __awaiter(this, void 0, void 0, function* () {
                if (result) {
                    if (!(yield managers.rootScope.getPremium())) {
                        PopupPremium.show({ feature: 'emoji_status' });
                        telegramWebView.dispatchWebViewEvent('emoji_status_failed', { error: 'SERVER_ERROR' });
                        return;
                    }
                    try {
                        yield managers.appUsersManager.updateEmojiStatus({
                            _: 'emojiStatus',
                            document_id: data.custom_emoji_id,
                            until: duration ? tsNow(true) + duration : undefined
                        });
                        toastNew({ langPackKey: 'SetAsEmojiStatusInfo' });
                        telegramWebView.dispatchWebViewEvent('emoji_status_set', undefined);
                    }
                    catch (err) {
                        console.log(err);
                        toastNew({ langPackKey: 'Error.AnError' });
                        telegramWebView.dispatchWebViewEvent('emoji_status_failed', { error: 'SERVER_ERROR' });
                    }
                }
                else {
                    telegramWebView.dispatchWebViewEvent('emoji_status_failed', { error: 'USER_DECLINED' });
                }
            }));
            popup.show();
        }), 'emoji_status_failed', { error: 'USER_DECLINED' });
        this.handleEmojiStatusAccess = this.debouncePopupMethod(() => __awaiter(this, void 0, void 0, function* () {
            const { telegramWebView, managers, webViewOptions } = this;
            const peer = yield managers.appProfileManager.getCachedFullUser(this.webViewOptions.botId);
            if (peer.pFlags.bot_can_manage_emoji_status) {
                telegramWebView.dispatchWebViewEvent('emoji_status_access_requested', { status: 'allowed' });
                return;
            }
            const defaultEmojis = yield managers.appStickersManager.getLocalStickerSet('inputStickerSetEmojiDefaultStatuses');
            const popup = PopupElement.createPopup(PopupWebAppEmojiStatusAccess, {
                botId: webViewOptions.botId.toPeerId(),
                defaultStatusEmojis: defaultEmojis.documents
            });
            popup.addEventListener('finish', (result) => __awaiter(this, void 0, void 0, function* () {
                if (result) {
                    if (!(yield managers.rootScope.getPremium())) {
                        PopupPremium.show({ feature: 'emoji_status' });
                        telegramWebView.dispatchWebViewEvent('emoji_status_access_requested', { status: 'cancelled' });
                        return;
                    }
                    try {
                        yield managers.appBotsManager.toggleEmojiStatusPermission(this.webViewOptions.botId, true);
                    }
                    catch (err) {
                        console.error(err);
                        toastNew({ langPackKey: 'Error.AnError' });
                        telegramWebView.dispatchWebViewEvent('emoji_status_access_requested', { status: 'cancelled' });
                        return;
                    }
                    telegramWebView.dispatchWebViewEvent('emoji_status_access_requested', { status: 'allowed' });
                }
                else {
                    telegramWebView.dispatchWebViewEvent('emoji_status_access_requested', { status: 'cancelled' });
                }
            }));
            popup.show();
        }), 'emoji_status_access_requested', { status: 'cancelled' });
        this.handleCheckLocation = () => __awaiter(this, void 0, void 0, function* () {
            const { telegramWebView } = this;
            const browserPermission = yield navigator.permissions.query({ name: 'geolocation' });
            if (browserPermission.state === 'denied') {
                telegramWebView.dispatchWebViewEvent('location_checked', { available: false });
                return;
            }
            const botPermission = yield this.managers.appBotsManager.readBotInternalStorage(this.webViewOptions.botId, 'locationPermission');
            telegramWebView.dispatchWebViewEvent('location_checked', {
                available: true,
                access_requested: botPermission != null,
                access_granted: botPermission === 'true'
            });
        });
        this._requestLocationPopup = false;
        this.handleRequestLocation = () => __awaiter(this, void 0, void 0, function* () {
            const botPermission = yield this.managers.appBotsManager.readBotInternalStorage(this.webViewOptions.botId, 'locationPermission');
            const sendLocation = () => {
                navigator.geolocation.getCurrentPosition((pos) => {
                    this.telegramWebView.dispatchWebViewEvent('location_requested', {
                        available: true,
                        latitude: pos.coords.latitude,
                        longitude: pos.coords.longitude,
                        altitude: pos.coords.altitude,
                        course: pos.coords.heading,
                        speed: pos.coords.speed,
                        horizontal_accuracy: pos.coords.accuracy,
                        vertical_accuracy: pos.coords.altitudeAccuracy,
                        course_accuracy: null,
                        speed_accuracy: null
                    });
                }, (err) => {
                    console.error(err);
                    this.telegramWebView.dispatchWebViewEvent('location_requested', { available: false });
                });
            };
            if (!botPermission) {
                if (this._requestLocationPopup)
                    return;
                this._requestLocationPopup = true;
                const popup = PopupElement.createPopup(PopupWebAppLocationAccess, {
                    botId: this.webViewOptions.botId.toPeerId()
                });
                popup.addEventListener('finish', (result) => __awaiter(this, void 0, void 0, function* () {
                    this._requestLocationPopup = false;
                    yield this.managers.appBotsManager.writeBotInternalStorage(this.webViewOptions.botId, 'locationPermission', String(result));
                    if (result) {
                        sendLocation();
                    }
                    else {
                        this.telegramWebView.dispatchWebViewEvent('location_requested', { available: false });
                    }
                }));
                popup.show();
                return;
            }
            if (botPermission === 'true') {
                sendLocation();
            }
            else {
                this.telegramWebView.dispatchWebViewEvent('location_requested', { available: false });
            }
        });
        this._gyroscopeFreqMs = -1;
        this._gyroscopeLastEvent = 0;
        this._accelerometerFreqMs = -1;
        this._accelerometerLastEvent = 0;
        this._deviceMotionTimeoutId = null;
        this.handleDeviceMotion = (event) => {
            if (this._deviceMotionTimeoutId !== null) {
                clearTimeout(this._deviceMotionTimeoutId);
                this._deviceMotionTimeoutId = null;
                if (this._gyroscopeFreqMs !== -1) {
                    if (event.rotationRate.alpha !== null && event.rotationRate.beta !== null && event.rotationRate.gamma !== null) {
                        this.telegramWebView.dispatchWebViewEvent('gyroscope_started', undefined);
                    }
                    else {
                        this.telegramWebView.dispatchWebViewEvent('gyroscope_failed', { error: 'UNSUPPORTED' });
                        return;
                    }
                }
                if (this._accelerometerFreqMs !== -1) {
                    if (event.acceleration.x !== null && event.acceleration.y !== null && event.acceleration.z !== null) {
                        this.telegramWebView.dispatchWebViewEvent('accelerometer_started', undefined);
                    }
                    else {
                        this.telegramWebView.dispatchWebViewEvent('accelerometer_failed', { error: 'UNSUPPORTED' });
                        return;
                    }
                }
            }
            const shouldEmitGyroscope = this._gyroscopeFreqMs !== -1 && performance.now() - this._gyroscopeLastEvent > this._gyroscopeFreqMs;
            const shouldEmitAccelerometer = this._accelerometerFreqMs !== -1 && performance.now() - this._accelerometerLastEvent > this._accelerometerFreqMs;
            if (shouldEmitGyroscope) {
                this._gyroscopeLastEvent = performance.now();
                this.telegramWebView.dispatchWebViewEvent('gyroscope_changed', {
                    x: event.rotationRate.alpha,
                    y: event.rotationRate.beta,
                    z: event.rotationRate.gamma
                });
            }
            if (shouldEmitAccelerometer) {
                this._accelerometerLastEvent = performance.now();
                this.telegramWebView.dispatchWebViewEvent('accelerometer_changed', {
                    x: event.acceleration.x,
                    y: event.acceleration.y,
                    z: event.acceleration.z
                });
            }
        };
        this._deviceOrientationFreqMs = -1;
        this._deviceOrientationAbsolute = false;
        this._deviceOrientationLastEvent = 0;
        this._deviceOrientationTimeoutId = null;
        this.handleDeviceOrientation = (event) => {
            if (this._deviceOrientationTimeoutId !== null) {
                clearTimeout(this._deviceOrientationTimeoutId);
                this._deviceOrientationTimeoutId = null;
                if (event.alpha !== null && event.beta !== null && event.gamma !== null) {
                    this.telegramWebView.dispatchWebViewEvent('device_orientation_started', undefined);
                }
                else {
                    this.telegramWebView.dispatchWebViewEvent('device_orientation_failed', { error: 'UNSUPPORTED' });
                    return;
                }
            }
            const shouldEmit = this._deviceOrientationFreqMs !== -1 && performance.now() - this._deviceOrientationLastEvent > this._deviceOrientationFreqMs;
            if (!shouldEmit)
                return;
            this._deviceOrientationLastEvent = performance.now();
            this.telegramWebView.dispatchWebViewEvent('device_orientation_changed', {
                absolute: event.absolute,
                alpha: event.alpha,
                beta: event.beta,
                gamma: event.gamma
            });
        };
        this._fileDownloadPending = false;
        this.handleFileDownload = (event) => __awaiter(this, void 0, void 0, function* () {
            if (this._fileDownloadPending)
                return;
            this._fileDownloadPending = true;
            const { telegramWebView, managers, webViewOptions } = this;
            try {
                const allow = yield managers.apiManager.invokeApiSingle('bots.checkDownloadFileParams', {
                    bot: yield managers.appUsersManager.getUserInput(webViewOptions.botId),
                    file_name: event.file_name,
                    url: event.url
                });
                if (!allow) {
                    telegramWebView.dispatchWebViewEvent('file_download_requested', { status: 'cancelled' });
                    return;
                }
            }
            catch (e) {
                telegramWebView.dispatchWebViewEvent('file_download_requested', { status: 'cancelled' });
                return;
            }
            const popup = PopupElement.createPopup(PopupPeer, 'popup-confirmation', {
                titleLangKey: 'BotDownloadPromptTitle',
                descriptionLangKey: 'BotDownloadPromptText',
                descriptionLangArgs: [
                    yield wrapPeerTitle({ peerId: webViewOptions.botId.toPeerId() }),
                    event.file_name
                ],
                buttons: [
                    {
                        langKey: 'BotDownloadAccept',
                        callback: () => {
                            this._fileDownloadPending = false;
                            telegramWebView.dispatchWebViewEvent('file_download_requested', { status: 'downloading' });
                            // try downloading with fetch
                            appDownloadManager.downloadToDisc({
                                media: {
                                    _: 'inputWebFileLocation',
                                    url: 'web-app-ext:' + event.url,
                                    access_hash: ''
                                },
                                fileName: event.file_name
                            }).catch((e) => {
                                this._fileDownloadPending = false;
                                PopupElement.createPopup(PopupPeer, 'popup-confirmation', {
                                    titleLangKey: 'BotDownloadPromptTitle',
                                    descriptionLangKey: 'BotDownloadPromptManual',
                                    buttons: [
                                        // <a download="..." /> only works for same-origin urls
                                        { langKey: 'Confirm', callback: () => safeWindowOpen(event.url) },
                                        { langKey: 'Cancel', isCancel: true }
                                    ]
                                }).show();
                            });
                        }
                    },
                    {
                        langKey: 'Cancel',
                        isCancel: true
                    }
                ]
            });
            popup.addEventListener('close', () => {
                if (this._fileDownloadPending) {
                    this._fileDownloadPending = false;
                    telegramWebView.dispatchWebViewEvent('file_download_requested', { status: 'cancelled' });
                }
            });
            popup.show();
        });
        safeAssign(this, options);
        this.listenerSetter = new ListenerSetter();
        this.managers = rootScope.managers;
        this.title.classList.add('web-app-title');
        this.header.classList.add('web-app-header');
        this.body.classList.add('web-app-body');
        this.footer = document.createElement('div');
        this.body.append(this.footer);
        this.footerCleanup = render(() => this._constructFooter(), this.footer);
        this.fullscreenButtons = document.createElement('div');
        this.fullscreenButtons.classList.add('web-app-fullscreen-buttons');
        this.body.append(this.fullscreenButtons);
        const fullscreenCloseButton = ButtonIcon('close');
        const fullscreenMoreButton = ButtonMenuToggle({
            listenerSetter: this.listenerSetter,
            buttons: this.getMenuButtons(),
            direction: 'bottom-left'
        });
        this.fullscreenButtons.append(fullscreenMoreButton, fullscreenCloseButton);
        attachClickEvent(fullscreenCloseButton, () => {
            document.exitFullscreen();
            this.forceHide();
        }, { listenerSetter: this.listenerSetter });
        this.listenerSetter.add(rootScope)('theme_changed', () => {
            this.setHeaderColor();
            this.sendTheme();
        });
        this.listenerSetter.add(rootScope)('attach_menu_bot', (attachMenuBot) => {
            if (this.webViewOptions.botId === attachMenuBot.bot_id) {
                this.attachMenuBot = attachMenuBot;
            }
        });
        if (!this.joinChat && this.webViewResultUrl._ === 'webViewResultUrl') {
            const queryId = this.webViewResultUrl.query_id;
            this.listenerSetter.add(rootScope)('web_view_result_sent', (_queryId) => {
                if (queryId === _queryId) {
                    this.forceHide();
                }
            });
        }
        if (this.joinChat) {
            this.listenerSetter.add(rootScope)('join_chat_webview_decision', this.onJoinChatWebViewDecision);
        }
    }
    // the origin the bot asked the mini app to stay on, when it asked at all — the bridge is bound to
    // it, so a document that replaces the mini app after a navigation away can neither reach the
    // handlers nor receive the answers meant for the mini app
    getSameOrigin() {
        var _a;
        const webViewResultUrl = this.webViewResultUrl;
        if (!((_a = webViewResultUrl === null || webViewResultUrl === void 0 ? void 0 : webViewResultUrl.pFlags) === null || _a === void 0 ? void 0 : _a.same_origin)) {
            return;
        }
        return new URL(webViewResultUrl.url).origin;
    }
    // the url is applied even before the web view exists — `createWebView` reads `webViewResultUrl.url`,
    // so a decision arriving while `init` is still awaiting is not lost
    loadExternal(url) {
        var _a, _b;
        this.webViewResultUrl.url = url;
        this.readyResult = undefined;
        (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.setOrigin(this.getSameOrigin());
        const iframe = (_b = this.telegramWebView) === null || _b === void 0 ? void 0 : _b.iframe;
        if (!iframe) {
            return;
        }
        this.hideWebViewContent();
        iframe.addEventListener('load', this.showWebViewContent, { once: true });
        iframe.src = this.getWebViewUrl(url);
    }
    hideWebViewContent() {
        var _a;
        const iframe = (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.iframe;
        if (!iframe) {
            return;
        }
        iframe.style.opacity = '0';
        iframe.classList.add('disable-hover');
    }
    getWebViewUrl(url) {
        return url.replace('tgWebAppVersion=8.0', 'tgWebAppVersion=9.0');
    }
    _constructFooter() {
        const [mainButtonState, setMainButtonState] = createSignal({
            is_visible: false,
            is_active: false,
            is_progress_visible: false,
            color: 'primary',
            text: '',
            text_color: '#ffffff',
            has_shine_effect: false,
            icon_custom_emoji_id: undefined
        });
        let mainButtonRef;
        const [secondaryButtonState, setSecondaryButtonState] = createSignal({
            is_visible: false,
            is_active: false,
            is_progress_visible: false,
            color: 'primary',
            text: '',
            text_color: '#ffffff',
            position: 'left',
            has_shine_effect: false,
            icon_custom_emoji_id: undefined
        });
        let secondaryButtonRef;
        this.setMainButtonState = (state) => {
            setMainButtonState(state);
            if (state.color)
                themeController.applyAppColor({
                    name: 'primary-color',
                    element: mainButtonRef,
                    hex: state.color,
                    darkenAlpha: 0.04
                });
            mainButtonRef.style.setProperty('--text-color', state.text_color);
        };
        this.setSecondaryButtonState = (state) => {
            setSecondaryButtonState(state);
            if (state.color)
                themeController.applyAppColor({
                    name: 'primary-color',
                    element: secondaryButtonRef,
                    hex: state.color,
                    darkenAlpha: 0.04
                });
            secondaryButtonRef.style.setProperty('--text-color', state.text_color);
        };
        attachClassName(this.footer, () => classNames('web-app-footer', (mainButtonState().is_visible || secondaryButtonState().is_visible) && 'is-visible', (mainButtonState().is_visible && secondaryButtonState().is_visible) && `has-two-buttons position-${secondaryButtonState().position}`));
        const ButtonContent = (props) => {
            return (<Transition name="fade" mode="outin">
          <span class="web-app-button-content text-overflow-no-wrap">
            <Show when={!props.state().is_progress_visible} fallback={<PreloaderTsx />}>
              <Show when={props.state().icon_custom_emoji_id}>
                {(docId) => wrapAdaptiveCustomEmoji({
                    docId: docId(),
                    size: 20,
                    wrapOptions: {
                        middleware: createMiddleware().get(),
                        textColor: props.state().text_color
                    }
                }).container}
              </Show>
              <EmojiTextTsx text={props.state().text}/>
            </Show>
          </span>
        </Transition>);
        };
        return (<>
        <ButtonTsx ref={secondaryButtonRef} class={classNames('btn-primary', 'btn-color-primary', 'web-app-button', 'web-app-button-secondary', secondaryButtonState().is_visible && 'is-visible', secondaryButtonState().is_active && 'is-active', secondaryButtonState().has_shine_effect && 'shimmer')} disabled={!secondaryButtonState().is_active} onClick={() => this.telegramWebView.dispatchWebViewEvent('secondary_button_pressed', undefined)}>
          <ButtonContent state={secondaryButtonState}/>
        </ButtonTsx>
        <ButtonTsx ref={mainButtonRef} class={classNames('btn-primary', 'web-app-button', 'btn-color-primary', mainButtonState().is_visible && 'is-visible', mainButtonState().has_shine_effect && 'shimmer')} disabled={!mainButtonState().is_active} onClick={() => this.telegramWebView.dispatchWebViewEvent('main_button_pressed', undefined)}>
          <ButtonContent state={mainButtonState}/>
        </ButtonTsx>
      </>);
    }
    getMenuButtons() {
        const botId = this.webViewOptions.botId;
        const botPeerId = botId.toPeerId();
        return [{
                icon: 'settings',
                text: 'BotSettings',
                onClick: () => {
                    this.telegramWebView.dispatchWebViewEvent('settings_button_pressed', undefined);
                },
                // verify: () => (this.attachMenuBot && this.attachMenuBot.pFlags.has_settings) || this.webViewOptions.hasSettings
                verify: () => this.showSettingsButton
            }, {
                icon: 'bots',
                text: 'BotWebViewOpenBot',
                onClick: () => {
                    this.forceHide();
                    appImManager.setInnerPeer({ peerId: botPeerId });
                },
                verify: () => { var _a; return this.webViewOptions.peerId !== botPeerId || ((_a = appImManager.chat) === null || _a === void 0 ? void 0 : _a.peerId) !== botPeerId; }
            }, {
                icon: 'rotate_left',
                text: 'BotWebViewReloadPage',
                onClick: () => {
                    var _a;
                    const fallbackReload = () => {
                        const oldWebView = this.telegramWebView;
                        const telegramWebView = this.createWebView();
                        oldWebView.iframe.replaceWith(telegramWebView.iframe);
                        oldWebView.destroy();
                        telegramWebView.onMount();
                    };
                    if (!((_a = this.readyResult) === null || _a === void 0 ? void 0 : _a.reload_supported)) {
                        fallbackReload();
                        return;
                    }
                    this.reloadTimeout = window.setTimeout(() => {
                        this.reloadTimeout = undefined;
                        fallbackReload();
                    }, 300);
                    this.telegramWebView.dispatchWebViewEvent('reload_iframe', undefined);
                },
                verify: () => true
            }, {
                icon: 'info',
                text: 'TermsOfUse',
                onClick: () => {
                    safeWindowOpen(I18n.format('WebAppDisclaimerUrl', true));
                },
                verify: () => true
            }, {
                icon: 'privacypolicy',
                text: 'BotPrivacyPolicy',
                onClick: () => openBotPrivacyPolicy(this.botInfo, () => {
                    this.forceHide();
                    appImManager.setInnerPeer({ peerId: botPeerId });
                    this.managers.appMessagesManager.sendText({ peerId: botPeerId, text: '/privacy' });
                }),
                verify: () => __awaiter(this, void 0, void 0, function* () { return !!(yield this.getBotInfo()); })
            }, {
                icon: 'flag',
                text: 'ReportChat',
                onClick: () => {
                    showPeerReport(botPeerId);
                },
                verify: () => __awaiter(this, void 0, void 0, function* () { return canReportBot(botPeerId, yield this.managers.appUsersManager.getUser(botId)); })
            }, /* {
              icon: 'plusround',
              text: 'WebApp.InstallBot',
              onClick: () => {
                appImManager.toggleBotInAttachMenu(botId, true).then(async(attachMenuBot) => {
                  this.attachMenuBot = attachMenuBot;
                });
              },
              verify: () => this.attachMenuBot && this.attachMenuBot.pFlags.inactive
            },  */
            {
                icon: 'delete',
                className: 'danger',
                text: 'BotWebViewDeleteBot',
                onClick: () => {
                    appImManager.toggleBotInAttachMenu(botId, false).then((attachMenuBot) => __awaiter(this, void 0, void 0, function* () {
                        this.attachMenuBot = attachMenuBot;
                        this.forceHide();
                    }));
                },
                verify: () => this.attachMenuBot && !this.attachMenuBot.pFlags.inactive,
                separator: true
            }];
    }
    getBotInfo() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.botInfo) {
                const { bot_info } = yield this.managers.appProfileManager.getProfile(this.webViewOptions.botId);
                this.botInfo = bot_info;
            }
            return this.botInfo;
        });
    }
    getThemeParams() {
        return themeController.getThemeParamsForWebView();
    }
    destroy() {
        var _a, _b;
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.destroy();
        this.listenerSetter.removeAll();
        clearTimeout(this.reloadTimeout);
        clearTimeout(this._deviceMotionTimeoutId);
        clearTimeout(this._deviceOrientationTimeoutId);
        window.removeEventListener('devicemotion', this.handleDeviceMotion);
        window.removeEventListener('deviceorientation', this.handleDeviceOrientation);
        window.removeEventListener('deviceorientationabsolute', this.handleDeviceOrientation);
        (_b = this.footerCleanup) === null || _b === void 0 ? void 0 : _b.call(this);
    }
    debouncePopupMethod(callback, resultType, debouncedResult) {
        let isOpen = false, debouncing = false;
        return ((...args) => __awaiter(this, void 0, void 0, function* () {
            if (isOpen) {
                return;
            }
            const { lastDispatchedWebViewEvent } = this.telegramWebView;
            if (!debouncing && (lastDispatchedWebViewEvent === null || lastDispatchedWebViewEvent === void 0 ? void 0 : lastDispatchedWebViewEvent.type) === resultType && lastDispatchedWebViewEvent.count >= 3) {
                debouncing = true;
                setTimeout(() => {
                    if (this.telegramWebView.lastDispatchedWebViewEvent === lastDispatchedWebViewEvent) {
                        this.telegramWebView.lastDispatchedWebViewEvent.count = 0;
                    }
                    debouncing = false;
                }, 3000);
            }
            if (debouncing) {
                this.telegramWebView.dispatchWebViewEvent(resultType, debouncedResult);
                return;
            }
            isOpen = true;
            try {
                yield callback(...args);
            }
            finally {
                isOpen = false;
            }
        }));
    }
    setupDeviceMotion() {
        window.removeEventListener('devicemotion', this.handleDeviceMotion);
        clearTimeout(this._deviceMotionTimeoutId);
        if (this._gyroscopeFreqMs !== -1 || this._accelerometerFreqMs !== -1) {
            window.addEventListener('devicemotion', this.handleDeviceMotion, true);
            this._deviceMotionTimeoutId = window.setTimeout(() => {
                if (this._gyroscopeFreqMs !== -1) {
                    this.telegramWebView.dispatchWebViewEvent('gyroscope_failed', { error: 'UNSUPPORTED' });
                }
                if (this._accelerometerFreqMs !== -1) {
                    this.telegramWebView.dispatchWebViewEvent('accelerometer_failed', { error: 'UNSUPPORTED' });
                }
            }, DEVICEMOTION_TIMEOUT);
        }
    }
    createWebView() {
        const telegramWebView = this.telegramWebView = new TelegramWebView({
            url: this.getWebViewUrl(this.webViewResultUrl.url), // fixme
            origin: this.getSameOrigin(),
            sandbox: SANDBOX_ATTRIBUTES,
            allow: 'camera; microphone; geolocation; accelerometer; gyroscope; magnetometer; device-orientation; clipboard-write;',
            onLoad: () => this.showWebViewContent()
        });
        this.hideWebViewContent();
        telegramWebView.iframe.allowFullscreen = true;
        telegramWebView.addMultipleEventsListeners({
            iframe_ready: (result) => {
                this.readyResult = result;
            },
            iframe_will_reload: () => {
                if (this.reloadTimeout) {
                    clearTimeout(this.reloadTimeout);
                    this.reloadTimeout = undefined;
                }
            },
            web_app_ready: () => {
                this.showWebViewContent();
            },
            web_app_data_send: ({ data }) => {
                if (!this.webViewOptions.isSimpleWebView || this.webViewOptions.fromSwitchWebView) {
                    return;
                }
                this.forceHide();
                this.managers.appAttachMenuBotsManager.sendWebViewData(this.webViewOptions.botId, this.webViewOptions.buttonText, data);
            },
            web_app_close: () => {
                this.forceHide();
            },
            web_app_open_link: ({ url }) => {
                this.managers.apiManager.getAppConfig().then((config) => {
                    var _a;
                    const url_ = new URL(url);
                    if ((_a = config.web_app_allowed_protocols) === null || _a === void 0 ? void 0 : _a.includes(url_.protocol.slice(0, -1))) {
                        safeWindowOpen(url);
                    }
                });
            },
            web_app_open_tg_link: ({ path_full }) => {
                appImManager.openUrl('https://t.me' + path_full);
                // this.forceHide();
            },
            web_app_open_invoice: ({ slug }) => {
                const link = {
                    _: INTERNAL_LINK_TYPE.INVOICE,
                    slug
                };
                internalLinkProcessor.processInvoiceLink(link).then((popupPayment) => {
                    popupPayment.addEventListener('finish', (result) => {
                        telegramWebView.dispatchWebViewEvent('invoice_closed', {
                            slug,
                            status: result
                        });
                    });
                });
            },
            web_app_request_theme: this.sendTheme,
            web_app_set_background_color: ({ color }) => this.setBodyColor(color),
            web_app_set_header_color: this.setHeaderColor,
            web_app_switch_inline_query: this.switchInlineQuery,
            web_app_setup_main_button: (opts) => this.setMainButtonState(opts),
            web_app_setup_secondary_button: (opts) => this.setSecondaryButtonState(opts),
            web_app_setup_back_button: this.setupBackButton,
            web_app_setup_settings_button: this.setupSettingsButton,
            web_app_setup_closing_behavior: ({ need_confirmation }) => this.isCloseConfirmationNeeded = !!need_confirmation,
            web_app_open_popup: this.debouncePopupMethod(this.openPopup, 'popup_closed', {}),
            web_app_open_scan_qr_popup: () => telegramWebView.dispatchWebViewEvent('scan_qr_popup_closed', {}),
            web_app_read_text_from_clipboard: this.handleReadClipboard,
            web_app_request_write_access: this.debouncePopupMethod(() => __awaiter(this, void 0, void 0, function* () {
                const botId = this.webViewOptions.botId;
                const canSendMessage = yield this.managers.appBotsManager.canSendMessage(botId);
                const status = { status: 'allowed' };
                if (!canSendMessage) {
                    try {
                        yield confirmationPopup({
                            titleLangKey: 'WebApp.WriteAccess.Title',
                            descriptionLangKey: 'WebApp.WriteAccess.Description',
                            descriptionLangArgs: [yield wrapPeerTitle({ peerId: botId.toPeerId(false) })],
                            button: {
                                langKey: 'OK'
                            }
                        });
                        yield this.managers.appBotsManager.allowSendMessage(botId);
                    }
                    catch (err) {
                        status.status = 'cancelled';
                    }
                }
                telegramWebView.dispatchWebViewEvent('write_access_requested', status);
            }), 'write_access_requested', { status: 'cancelled' }),
            web_app_request_phone: this.debouncePopupMethod(() => __awaiter(this, void 0, void 0, function* () {
                const status = { status: 'sent' };
                try {
                    const botId = this.webViewOptions.botId;
                    yield this.managers.appMessagesManager.unblockBot(botId);
                    yield appImManager.requestPhone(botId.toPeerId(false));
                }
                catch (err) {
                    status.status = 'cancelled';
                }
                telegramWebView.dispatchWebViewEvent('phone_requested', status);
            }), 'phone_requested', { status: 'cancelled' }),
            web_app_request_chat: this.debouncePopupMethod((_a) => __awaiter(this, [_a], void 0, function* ({ req_id }) {
                const botId = this.webViewOptions.botId;
                let sent = false;
                try {
                    const button = yield this.managers.appAttachMenuBotsManager.getRequestedWebViewButton(botId, req_id);
                    if ((button === null || button === void 0 ? void 0 : button._) !== 'keyboardButtonRequestPeer' || button.peer_type._ === 'requestPeerTypeCreateBot') {
                        throw new Error('REQUEST_CHAT_UNSUPPORTED');
                    }
                    const requestingPeerId = botId.toPeerId(false);
                    const requestedPeerIds = yield selectRequestPeers({ button, requestingPeerId });
                    yield this.managers.appMessagesManager.sendBotRequestedPeer(requestingPeerId, button.button_id, requestedPeerIds, { webappReqId: req_id });
                    sent = true;
                }
                catch (_b) { }
                telegramWebView.dispatchWebViewEvent(sent ? 'requested_chat_sent' : 'requested_chat_failed', { req_id });
            }), 'requested_chat_failed', { req_id: '' }),
            web_app_invoke_custom_method: (_a) => __awaiter(this, [_a], void 0, function* ({ req_id, method, params }) {
                let result, error;
                try {
                    result = yield this.managers.appAttachMenuBotsManager.invokeWebViewCustomMethod(this.webViewOptions.botId, method, params);
                }
                catch (_error) {
                    error = _error;
                }
                telegramWebView.dispatchWebViewEvent('custom_method_invoked', {
                    req_id,
                    result: result && JSON.parse(result.data),
                    error: error === null || error === void 0 ? void 0 : error.type
                });
            }),
            web_app_biometry_get_info: () => telegramWebView.dispatchWebViewEvent('biometry_info_received', {
                available: false,
                access_requested: false,
                access_granted: false,
                token_saved: false,
                device_id: ''
            }),
            web_app_trigger_haptic_feedback: this.handleHapticFeedback,
            web_app_set_bottom_bar_color: ({ color }) => {
                this.footer.style.setProperty('--bg-color', color);
                const luminance = calculateLuminance(hexToRgb(color));
                const borderColor = mixColors(luminance > 0.5 ? [0, 0, 0] : [255, 255, 255], hexToRgb(color), 0.2);
                this.footer.style.setProperty('--border-color', rgbaToHexa(borderColor));
            },
            // we can't use w3c sensors reliably with iframes unfortunately: https://w3c.github.io/sensors/#focused-area :c
            web_app_start_accelerometer: (data) => {
                this._accelerometerFreqMs = clamp(data.refresh_rate, 20, 1000);
                this.setupDeviceMotion();
            },
            web_app_stop_accelerometer: () => {
                this._accelerometerFreqMs = -1;
                this.setupDeviceMotion();
                this.telegramWebView.dispatchWebViewEvent('accelerometer_stopped', undefined);
            },
            web_app_start_gyroscope: (data) => {
                this._gyroscopeFreqMs = clamp(data.refresh_rate, 20, 1000);
                this.setupDeviceMotion();
            },
            web_app_stop_gyroscope: () => {
                this._gyroscopeFreqMs = -1;
                this.setupDeviceMotion();
                this.telegramWebView.dispatchWebViewEvent('gyroscope_stopped', undefined);
            },
            web_app_start_device_orientation: (data) => {
                this._deviceOrientationFreqMs = clamp(data.refresh_rate, 20, 1000);
                this._deviceOrientationAbsolute = data.need_absolute && !IS_SAFARI;
                const eventName = this._deviceOrientationAbsolute ? 'deviceorientationabsolute' : 'deviceorientation';
                window.addEventListener(eventName, this.handleDeviceOrientation, true);
                this._deviceOrientationTimeoutId = window.setTimeout(() => {
                    this.telegramWebView.dispatchWebViewEvent('device_orientation_failed', { error: 'UNSUPPORTED' });
                }, DEVICEMOTION_TIMEOUT);
            },
            web_app_stop_device_orientation: () => {
                this._deviceOrientationFreqMs = -1;
                const eventName = this._deviceOrientationAbsolute ? 'deviceorientationabsolute' : 'deviceorientation';
                window.removeEventListener(eventName, this.handleDeviceOrientation);
                this.telegramWebView.dispatchWebViewEvent('device_orientation_stopped', undefined);
                clearTimeout(this._deviceOrientationTimeoutId);
            },
            web_app_add_to_home_screen: (data) => {
                telegramWebView.dispatchWebViewEvent('home_screen_failed', { error: 'UNSUPPORTED' });
            },
            web_app_check_home_screen: (data) => {
                telegramWebView.dispatchWebViewEvent('home_screen_checked', { status: 'unsupported' });
            },
            web_app_set_emoji_status: this.handleSetEmojiStatus,
            web_app_request_emoji_status_access: this.handleEmojiStatusAccess,
            web_app_check_location: this.handleCheckLocation,
            web_app_request_location: this.handleRequestLocation,
            web_app_open_location_settings: () => __awaiter(this, void 0, void 0, function* () {
                const botPermission = yield this.managers.appBotsManager.readBotInternalStorage(this.webViewOptions.botId, 'locationPermission');
                if (botPermission == null)
                    return;
                appImManager.setInnerPeer({ peerId: this.webViewOptions.botId.toPeerId() });
                appSidebarRight.toggleSidebar(true);
            }),
            web_app_request_file_download: this.handleFileDownload,
            web_app_device_storage_save_key: (_a) => __awaiter(this, [_a], void 0, function* ({ req_id, key, value }) {
                const error = yield this.managers.appBotsManager.writeBotDeviceStorage(this.webViewOptions.botId, key, value);
                if (error) {
                    this.telegramWebView.dispatchWebViewEvent('device_storage_failed', { req_id, error });
                }
                else {
                    this.telegramWebView.dispatchWebViewEvent('device_storage_key_saved', { req_id });
                }
            }),
            web_app_device_storage_get_key: (_a) => __awaiter(this, [_a], void 0, function* ({ req_id, key }) {
                const value = yield this.managers.appBotsManager.readBotDeviceStorage(this.webViewOptions.botId, key);
                this.telegramWebView.dispatchWebViewEvent('device_storage_key_received', { req_id, value: value !== null && value !== void 0 ? value : null });
            }),
            web_app_device_storage_clear: (_a) => __awaiter(this, [_a], void 0, function* ({ req_id }) {
                yield this.managers.appBotsManager.clearBotDeviceStorage(this.webViewOptions.botId);
                this.telegramWebView.dispatchWebViewEvent('device_storage_cleared', { req_id });
            }),
            web_app_request_fullscreen: () => {
                if (document.fullscreenElement === this.body) {
                    this.telegramWebView.dispatchWebViewEvent('fullscreen_failed', { error: 'ALREADY_FULLSCREEN' });
                    return;
                }
                this.body.requestFullscreen().catch((err) => {
                    console.error(err);
                    this.telegramWebView.dispatchWebViewEvent('fullscreen_failed', { error: 'UNSUPPORTED' });
                });
            },
            web_app_exit_fullscreen: () => {
                if (document.fullscreenElement === this.body) {
                    document.exitFullscreen();
                }
                telegramWebView.dispatchWebViewEvent('fullscreen_changed', { is_fullscreen: false });
            },
            web_app_secure_storage_save_key: ({ req_id }) => telegramWebView.dispatchWebViewEvent('secure_storage_failed', { req_id, error: 'UNSUPPORTED' }),
            web_app_secure_storage_get_key: ({ req_id }) => telegramWebView.dispatchWebViewEvent('secure_storage_failed', { req_id, error: 'UNSUPPORTED' }),
            web_app_secure_storage_restore_key: ({ req_id }) => telegramWebView.dispatchWebViewEvent('secure_storage_failed', { req_id, error: 'UNSUPPORTED' }),
            web_app_secure_storage_clear: ({ req_id }) => telegramWebView.dispatchWebViewEvent('secure_storage_failed', { req_id, error: 'UNSUPPORTED' }),
            web_app_share_to_story: () => {
                toastNew({ langPackKey: 'BotStorySharingNotSupported' });
            },
            web_app_send_prepared_message: this.debouncePopupMethod((_a) => __awaiter(this, [_a], void 0, function* ({ id }) {
                let message;
                try {
                    message = yield this.managers.appBotsManager.getPreparedMessage(this.webViewOptions.botId, id);
                }
                catch (err) {
                    this.telegramWebView.dispatchWebViewEvent('prepared_message_failed', { error: err.code });
                    return;
                }
                const popup = PopupElement.createPopup(PopupWebAppPreparedMessage, {
                    message,
                    botId: this.webViewOptions.botId
                });
                popup.addEventListener('finish', (error) => __awaiter(this, void 0, void 0, function* () {
                    if (error) {
                        this.telegramWebView.dispatchWebViewEvent('prepared_message_failed', { error });
                    }
                    else {
                        this.telegramWebView.dispatchWebViewEvent('prepared_message_sent', undefined);
                        this.forceHide();
                    }
                }));
                popup.show();
            }), 'prepared_message_failed', { error: 'USER_DECLINED' }),
            web_app_verify_age: (_a) => __awaiter(this, [_a], void 0, function* ({ passed, age }) {
                var _b, _c;
                if (!passed)
                    return;
                const config = yield this.managers.apiManager.getAppConfig();
                // * only the configured age-verification bot may attest age — otherwise any
                // * third-party Mini App could self-enable sensitive content
                const verifyAgeBotUsername = ((_b = config.verify_age_bot_username) !== null && _b !== void 0 ? _b : 'TelegramAge').toLowerCase();
                const usernames = yield this.managers.appPeersManager.getPeerActiveUsernames(this.getPeerId());
                if (!usernames.some((username) => username.toLowerCase() === verifyAgeBotUsername)) {
                    return;
                }
                const minAge = (_c = config.verify_age_min) !== null && _c !== void 0 ? _c : 18;
                if (age < minAge) {
                    toastNew({ langPackKey: 'AgeVerification.Failed' });
                    return;
                }
                yield this.managers.appPrivacyManager.notifyAgeVerified();
            })
        });
        telegramWebView.iframe.classList.add('payment-verification');
        return telegramWebView;
    }
    getPeerId() {
        if (this.attachMenuBot) {
            return this.attachMenuBot.bot_id.toPeerId(false);
        }
        else {
            return this.webViewOptions.botId.toPeerId(false);
        }
    }
    getTitle(plain) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.attachMenuBot) {
                const peerId = this.getPeerId();
                if (plain)
                    return getPeerTitle({ peerId, plainText: true });
                else
                    return wrapPeerTitle({ peerId });
            }
            else {
                if (plain)
                    return this.attachMenuBot.short_name;
                else
                    return wrapEmojiText(this.attachMenuBot.short_name);
            }
        });
    }
    notifyVisible(visible) {
        var _a;
        (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.dispatchWebViewEvent('visibility_changed', { is_visible: visible });
    }
    init(mountCallback) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d, _e, _f, _g;
            if (!this.attachMenuBot || !IS_WEB_APP_BROWSER_SUPPORTED) {
                const title = yield this.getTitle(false);
                if (this.destroyed) {
                    return;
                }
                this.title.append(title);
            }
            let hasIcon = false;
            this.iconElement = document.createElement('span');
            /* if(this.webViewOptions.app) {
        
            } else  */ try {
                const attachMenuBot = (_a = this.attachMenuBot) !== null && _a !== void 0 ? _a : yield this.managers.appAttachMenuBotsManager.getAttachMenuBot(this.webViewOptions.botId);
                if (this.destroyed) {
                    return;
                }
                const icon = getAttachMenuBotIcon(attachMenuBot);
                if (icon) {
                    yield wrapAttachBotIcon({
                        element: this.iconElement,
                        doc: icon.icon,
                        size: 80,
                        textColor: () => 'secondary-text-color',
                        strokeWidth: () => .5
                    });
                    if (this.destroyed) {
                        return;
                    }
                    hasIcon = true;
                }
            }
            catch (err) { }
            if (this.destroyed) {
                return;
            }
            const botInfo = yield this.getBotInfo();
            if (this.destroyed) {
                return;
            }
            const bodyColorFromSettings = themeController.isNight() ? (_b = botInfo.app_settings) === null || _b === void 0 ? void 0 : _b.background_dark_color : (_c = botInfo.app_settings) === null || _c === void 0 ? void 0 : _c.background_color;
            const headerColorFromSettings = themeController.isNight() ? (_d = botInfo.app_settings) === null || _d === void 0 ? void 0 : _d.header_dark_color : (_e = botInfo.app_settings) === null || _e === void 0 ? void 0 : _e.header_color;
            if ((_f = botInfo === null || botInfo === void 0 ? void 0 : botInfo.app_settings) === null || _f === void 0 ? void 0 : _f.placeholder_path) {
                const { svg, path } = createSvgFromBytes(botInfo.app_settings.placeholder_path);
                path.setAttributeNS(null, 'fill', 'currentColor');
                this.iconElement = svg;
                hasIcon = true;
            }
            if (hasIcon) {
                this.iconElement.classList.add('web-app-icon');
            }
            else {
                this.iconElement = undefined;
            }
            const telegramWebView = this.createWebView();
            this.setBodyColor(bodyColorFromSettings ? rgbIntToHex(bodyColorFromSettings) : this.getThemeParams().bg_color);
            this.setHeaderColor(headerColorFromSettings ? { color: rgbIntToHex(headerColorFromSettings) } : { color_key: 'bg_color' });
            this.body.prepend(...[this.iconElement, telegramWebView.iframe].filter(Boolean));
            this.listenerSetter.add(this.body)('fullscreenchange', () => {
                var _a, _b;
                const isFullscreen = document.fullscreenElement === this.body;
                (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.dispatchWebViewEvent('fullscreen_changed', { is_fullscreen: isFullscreen });
                (_b = this.telegramWebView) === null || _b === void 0 ? void 0 : _b.dispatchWebViewEvent('content_safe_area_changed', {
                    top: isFullscreen ? 56 : 0,
                    left: 0,
                    right: 0,
                    bottom: 0
                });
                this.body.classList.toggle('is-fullscreen', isFullscreen);
            });
            if (this.webViewOptions.fullscreen || ((_g = this.webViewResultUrl) === null || _g === void 0 ? void 0 : _g.pFlags.fullscreen)) {
                this.body.requestFullscreen().catch((err) => {
                    var _a;
                    if (this.destroyed) {
                        return;
                    }
                    console.error(err);
                    (_a = this.telegramWebView) === null || _a === void 0 ? void 0 : _a.dispatchWebViewEvent('fullscreen_failed', { error: 'UNSUPPORTED' });
                });
            }
            Promise.resolve(mountCallback()).then(() => {
                if (this.destroyed) {
                    return;
                }
                telegramWebView.onMount();
                if (!this.joinChat && !this.webViewOptions.isSimpleWebView && this.webViewResultUrl.query_id) {
                    setTimeout(() => this.prolongWebView(), 50e3);
                }
            });
        });
    }
    prolongWebView() {
        this.managers.appAttachMenuBotsManager.prolongWebView(Object.assign({ queryId: this.webViewResultUrl.query_id }, this.webViewOptions)).then(() => {
            if (this.destroyed) {
                return;
            }
            setTimeout(() => {
                if (this.destroyed) {
                    return;
                }
                this.prolongWebView();
            }, 50e3);
        }, (err) => {
            if (this.destroyed) {
                return;
            }
            if (err.type === 'QUERY_ID_INVALID') {
                this.forceHide();
            }
            else {
                console.error('web app prolong error', err);
            }
        });
    }
}
