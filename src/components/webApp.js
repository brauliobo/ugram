import {hexToRgb, calculateLuminance, getTextColor, calculateOpacity, rgbaToRgb, rgbIntToHex, mixColors, rgbaToHexa} from '@helpers/color';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import ListenerSetter from '@helpers/listenerSetter';
import safeAssign from '@helpers/object/safeAssign';
import themeController from '@helpers/themeController';
import I18n from '@lib/langPack';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import host, {HOST_EVENTS} from '@/host';
import {appImManager} from '@lib/appImManagerInstance';
import TelegramWebView from '@components/telegramWebView';
import wrapAttachBotIcon from '@components/wrappers/attachBotIcon';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import classNames from '@helpers/string/classNames';
import IS_WEB_APP_BROWSER_SUPPORTED from '@environment/webAppBrowserSupport';
import {wrapAdaptiveCustomEmoji} from '@components/wrappers/customEmojiSimple';
import {getMiddleware} from '@helpers/middleware';
import {openBotPrivacyPolicy} from '@helpers/getBotPrivacyPolicy';
import {PreloaderTsx} from '@components/putPreloader';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import {showPeerReport} from '@components/popups/reportAd';
import {attachWebAppEventBridge} from '@components/webAppHandlers';
import '@/scss/partials/_webApp.scss';
import backend, {BACKEND_EVENTS} from '@backend';
import {JoinChatBotResultKind} from '@backend/model';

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
    safeAssign(this, options);
    this.listenerSetter = new ListenerSetter();
    
    this.header.classList.add('web-app-header');
    this.title.classList.add('web-app-title');
    this.body.classList.add('web-app-body');
    this.footer = document.createElement('div');
    this.body.append(this.footer);
    this.fullscreenButtons = document.createElement('div');
    this.fullscreenButtons.className = 'web-app-fullscreen-buttons';
    this.body.append(this.fullscreenButtons);
    const close = ButtonIcon('close');
    const more = ButtonMenuToggle({listenerSetter: this.listenerSetter, buttons: this.getMenuButtons(), direction: 'bottom-left'});
    this.fullscreenButtons.append(more, close);
    attachClickEvent(close, () => {
      document.exitFullscreen?.();
      this.forceHide();
    }, {listenerSetter: this.listenerSetter});
    this.footerCleanup = this._constructFooter();
    this.listenerSetter.own(host.events.on(HOST_EVENTS.THEME_CHANGED, () => {
      this.setHeaderColor();
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.ATTACH_MENU_BOT, (attachMenuBot) => {
      if(this.webViewOptions?.botId === backend.model.peer.attachMenuBot(attachMenuBot)?.peerId) {
        this.attachMenuBot = attachMenuBot;
      }
    }));
    if(!this.joinChat && backend.model.keyboard.isWebViewResultUrl(this.webViewResultUrl)) {
      const queryId = backend.model.keyboard.webViewQueryId(this.webViewResultUrl);
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.WEB_VIEW_RESULT_SENT, (_queryId) => {
        if(queryId === _queryId) {
          this.forceHide();
        }
      }));
    }
    if(this.joinChat) {
      this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.JOIN_CHAT_WEBVIEW_DECISION, this.onJoinChatWebViewDecision));
    }
  }

  onJoinChatWebViewDecision = (update) => {
    const updateQueryId = backend.model.keyboard.webViewQueryId(update);
    if(!this.joinChat?.queryIds?.some((queryId) => String(queryId) === String(updateQueryId))) {
      return;
    }
    if(this.joinChatDecisionHandled) {
      return;
    }
    if(backend.model.chatInvite.joinBotResultKind(update.result) === JoinChatBotResultKind.WEB_VIEW) {
      this.loadExternal(update.result.url);
      return;
    }
    this.joinChatDecisionHandled = true;
    this.forceHide();
  };

  onBackClick = () => {
    this.telegramWebView?.dispatchWebViewEvent('back_button_pressed', undefined);
    return false;
  };

  getSameOrigin() {
    if(!backend.model.keyboard.isWebViewSameOrigin(this.webViewResultUrl)) return;
    return new URL(this.webViewResultUrl.url).origin;
  }

  loadExternal(url) {
    this.webViewResultUrl.url = url;
    this.readyResult = undefined;
    this.telegramWebView?.setOrigin(this.getSameOrigin());
    const iframe = this.telegramWebView?.iframe;
    if(!iframe) return;
    this.hideWebViewContent();
    iframe.addEventListener('load', this.showWebViewContent, {once: true});
    iframe.src = this.getWebViewUrl(url);
  }

  showWebViewContent = () => {
    this.iconElement && (this.iconElement.style.opacity = '0');
    const iframe = this.telegramWebView?.iframe;
    if(!iframe) return;
    iframe.style.opacity = '1';
    iframe.classList.remove('disable-hover');
  };

  hideWebViewContent() {
    const iframe = this.telegramWebView?.iframe;
    if(!iframe) return;
    iframe.style.opacity = '0';
    iframe.classList.add('disable-hover');
  }

  getWebViewUrl(url) {
    return url.replace('tgWebAppVersion=8.0', 'tgWebAppVersion=9.0');
  }

  _constructFooter() {
    const defaults = {
      main: {is_visible: false, is_active: false, is_progress_visible: false, text: '', text_color: '#ffffff', color: 'primary', has_shine_effect: false},
      secondary: {is_visible: false, is_active: false, is_progress_visible: false, text: '', text_color: '#ffffff', color: 'primary', position: 'left', has_shine_effect: false}
    };
    const state = {main: {...defaults.main}, secondary: {...defaults.secondary}};
    const createButton = (name, eventName, extraClass) => {
      const button = document.createElement('button');
      button.className = classNames('btn-primary', 'btn-color-primary', 'web-app-button', extraClass);
      button.addEventListener('click', () => this.telegramWebView?.dispatchWebViewEvent(eventName, undefined));
      const update = () => {
        const value = state[name];
        button.disabled = !value.is_active;
        button.classList.toggle('is-visible', !!value.is_visible);
        button.classList.toggle('is-active', !!value.is_active);
        button.classList.toggle('shimmer', !!value.has_shine_effect);
        button.style.setProperty('--text-color', value.text_color || '#ffffff');
        button.replaceChildren();
        if(value.is_progress_visible) {
          button.append(PreloaderTsx());
          return;
        }
        if(value.icon_custom_emoji_id) {
          const middleware = getMiddleware();
          const emoji = wrapAdaptiveCustomEmoji({
            docId: value.icon_custom_emoji_id,
            size: 20,
            wrapOptions: {middleware: middleware.get(), textColor: value.text_color}
          });
          button.append(emoji.container);
          emoji.loadPromise.finally(() => middleware.destroy());
        }
        button.append(wrapEmojiText(value.text || ''));
      };
      update();
      return {button, update};
    };
    const secondary = createButton('secondary', 'secondary_button_pressed', 'web-app-button-secondary');
    const main = createButton('main', 'main_button_pressed', '');
    this.footer.className = 'web-app-footer';
    this.footer.append(secondary.button, main.button);
    const update = () => {
      secondary.update();
      main.update();
      this.footer.classList.toggle('is-visible', state.main.is_visible || state.secondary.is_visible);
      this.footer.classList.toggle('has-two-buttons', state.main.is_visible && state.secondary.is_visible);
      this.footer.classList.toggle(`position-${state.secondary.position}`, state.main.is_visible && state.secondary.is_visible);
    };
    this.setMainButtonState = (value) => {
      Object.assign(state.main, value);
      if(value.color) themeController.applyAppColor({name: 'primary-color', element: main.button, hex: value.color, darkenAlpha: 0.04});
      update();
    };
    this.setSecondaryButtonState = (value) => {
      Object.assign(state.secondary, value);
      if(value.color) themeController.applyAppColor({name: 'primary-color', element: secondary.button, hex: value.color, darkenAlpha: 0.04});
      update();
    };
    return () => this.footer.replaceChildren();
  }

  getMenuButtons() {
    const botId = this.webViewOptions?.botId;
    const botPeerId = botId?.toPeerId?.();
    return [
      {icon: 'settings', text: 'BotSettings', onClick: () => this.telegramWebView?.dispatchWebViewEvent('settings_button_pressed'), verify: () => this.showSettingsButton},
      {icon: 'bots', text: 'BotWebViewOpenBot', onClick: async() => {
        this.forceHide();
        if(botPeerId) appImManager.setInnerPeer({peerId: botPeerId});
      }, verify: async() => {
        return this.webViewOptions?.peerId !== botPeerId || appImManager.chat?.peerId !== botPeerId;
      }},
      {icon: 'rotate_left', text: 'BotWebViewReloadPage', onClick: () => this.telegramWebView?.iframe?.contentWindow?.location.reload(), verify: () => true},
      {icon: 'info', text: 'TermsOfUse', onClick: () => safeWindowOpen(I18n.format('WebAppDisclaimerUrl', true)), verify: () => true},
      {icon: 'privacypolicy', text: 'BotPrivacyPolicy', onClick: async() => {
        const info = await this.getBotInfo();
        openBotPrivacyPolicy(info, () => {
          this.forceHide();
          if(botPeerId) {
            void appImManager.setInnerPeer({peerId: botPeerId});
            backend.messages.sendText({peerId: botPeerId, text: '/privacy'});
          }
        });
      }, verify: async() => !!(await this.getBotInfo())},
      {icon: 'flag', text: 'ReportChat', onClick: async() => {
        if(botPeerId) showPeerReport(botPeerId);
      }, verify: async() => !!botId && backend.model.peer.canReportBot(botPeerId, await backend.peers.get(botPeerId))},
      {icon: 'delete', className: 'danger', text: 'BotWebViewDeleteBot', onClick: async() => { await backend.bots.toggleBotInAttachMenu({botId, enabled: false}); this.forceHide(); }, verify: () => this.attachMenuBot && !backend.model.peer.isAttachMenuBotInactive(this.attachMenuBot), separator: true}
    ];
  }

  async getBotInfo() {
    if(!this.botInfo) {
      const result = await backend.profile.getFull({peerId: this.webViewOptions.botId.toPeerId(false)});
      this.botInfo = backend.model.peer.botInfos(result)[0];
    }
    return this.botInfo;
  }

  getThemeParams() {
    return themeController.getThemeParamsForWebView();
  }

  sendTheme = () => this.telegramWebView?.dispatchWebViewEvent('theme_changed', {theme_params: this.getThemeParams()});

  setBodyColor = (color) => {
    const resolved = typeof color === 'object' && color !== null ? color.color : color;
    if(resolved) this.body.style.backgroundColor = resolved;
  };

  setHeaderColor = (color = this.lastHeaderColor || {color_key: 'bg_color'}) => {
    this.lastHeaderColor = color;
    const hex = color.color;
    const background = hex || this.getThemeParams()[color.color_key];
    this.header.style.backgroundColor = background;
    if(hex) {
      const rgb = hexToRgb(hex);
      const luminance = calculateLuminance(rgb);
      const textColor = getTextColor(luminance);
      const textOpacity = calculateOpacity(luminance, 2.5);
      const textRgb = rgbaToRgb([...textColor, textOpacity], rgb);
      this.title.style.color = `rgb(${textColor.join(',')})`;
      this.header.style.setProperty('--secondary-text-color', `rgb(${textRgb.join(', ')})`);
      this.header.style.setProperty('--light-secondary-text-color', `rgba(${textColor.join(', ')}, .08)`);
      this.header.style.setProperty('--border-color', `rgba(${textColor.join(', ')}, .08)`);
    }
  };

  createWebView() {
    const webView = this.telegramWebView = new TelegramWebView({
      url: this.getWebViewUrl(this.webViewResultUrl.url),
      origin: this.getSameOrigin(),
      sandbox: SANDBOX_ATTRIBUTES,
      allow: 'camera; microphone; geolocation; accelerometer; gyroscope; magnetometer; device-orientation; clipboard-write;',
      onLoad: this.showWebViewContent
    });
    webView.iframe.allowFullscreen = true;
    this.hideWebViewContent();
    webView.addMultipleEventsListeners({
      iframe_ready: (result) => { this.readyResult = result; },
      web_app_ready: this.showWebViewContent,
      web_app_close: () => this.forceHide(),
      web_app_open_link: ({url}) => safeWindowOpen(url),
      web_app_open_tg_link: ({path_full}) => void appImManager.openUrl('https://t.me' + path_full),
      web_app_request_theme: this.sendTheme,
      web_app_set_background_color: ({color} = {}) => this.setBodyColor(color),
      web_app_set_header_color: this.setHeaderColor,
      web_app_setup_main_button: this.setMainButtonState,
      web_app_setup_secondary_button: this.setSecondaryButtonState,
      web_app_setup_back_button: ({is_visible}) => this.onBackStatus?.(is_visible),
      web_app_setup_settings_button: ({is_visible}) => { this.showSettingsButton = is_visible; },
      web_app_setup_closing_behavior: ({need_confirmation}) => { this.isCloseConfirmationNeeded = !!need_confirmation; },
      web_app_set_bottom_bar_color: ({color}) => {
        this.footer.style.setProperty('--bg-color', color);
        const rgb = hexToRgb(color);
        const border = mixColors(calculateLuminance(rgb) > .5 ? [0, 0, 0] : [255, 255, 255], rgb, .2);
        this.footer.style.setProperty('--border-color', rgbaToHexa(border));
      }
    });
    this.eventBridgeCleanup?.();
    this.eventBridgeCleanup = attachWebAppEventBridge(this);
    return webView;
  }

  getPeerId() {
    return backend.model.peer.attachMenuBot(this.attachMenuBot)?.peerId || this.webViewOptions.botId.toPeerId(false);
  }

  async getTitle(plain) {
    const shortName = backend.model.peer.attachMenuBot(this.attachMenuBot)?.shortName;
    if(shortName !== undefined) return plain ? shortName : wrapEmojiText(shortName);
    const peerId = this.getPeerId();
    return plain ? getPeerTitle({peerId, plainText: true}) : wrapPeerTitle({peerId});
  }

  notifyVisible(visible) {
    this.telegramWebView?.dispatchWebViewEvent('visibility_changed', {is_visible: visible});
  }

  async init(mountCallback) {
    if(!this.attachMenuBot || !IS_WEB_APP_BROWSER_SUPPORTED) {
      const title = await this.getTitle(false);
      if(this.destroyed) return;
      this.title.append(title);
    }
    this.iconElement = document.createElement('span');
    try {
      const attachMenuBot = this.attachMenuBot || await backend.bots.getAttachMenuBot(this.webViewOptions.botId);
      const icon = backend.model.media.attachMenuBotIcon(attachMenuBot);
      if(icon) {
        await wrapAttachBotIcon({element: this.iconElement, doc: icon.icon, size: 80, textColor: () => 'secondary-text-color', strokeWidth: () => .5});
        this.iconElement.classList.add('web-app-icon');
      }
    } catch{}
    const botInfo = await this.getBotInfo().catch(() => undefined);
    const botAppColors = backend.model.peer.botAppColors(botInfo, themeController.isNight());
    const bodyColor = botAppColors?.background;
    const headerColor = botAppColors?.header;
    const webView = this.createWebView();
    this.setBodyColor(bodyColor ? rgbIntToHex(bodyColor) : this.getThemeParams().bg_color);
    this.setHeaderColor(headerColor ? {color: rgbIntToHex(headerColor)} : undefined);
    this.body.prepend(...[this.iconElement, webView.iframe].filter(Boolean));
    if(this.webViewOptions.fullscreen || backend.model.keyboard.isWebViewFullscreen(this.webViewResultUrl)) {
      webView.dispatchEvent('web_app_request_fullscreen');
    }
    await mountCallback?.();
    if(this.destroyed) return;
    webView.onMount();
    this.listenerSetter.own(host.events.on(HOST_EVENTS.THEME_CHANGED, this.sendTheme));
    if(backend.model.keyboard.webViewQueryId(this.webViewResultUrl) && !this.webViewOptions.isSimpleWebView) {
      this.prolongTimeout = setTimeout(() => this.prolongWebView(), 50_000);
    }
  }

  destroy() {
    if(this.destroyed) return;
    this.destroyed = true;
    this.eventBridgeCleanup?.();
    this.eventBridgeCleanup = undefined;
    this.telegramWebView?.destroy();
    this.listenerSetter.removeAll();
    this.footerCleanup?.();
    clearTimeout(this.reloadTimeout);
    clearTimeout(this.prolongTimeout);
    this.body.replaceChildren();
  }

  prolongWebView() {
    backend.bots.prolongWebView({queryId: backend.model.keyboard.webViewQueryId(this.webViewResultUrl), ...this.webViewOptions}).then(() => {
      if(!this.destroyed) this.prolongTimeout = setTimeout(() => this.prolongWebView(), 50_000);
    }, (error) => {
      if(error?.type === 'QUERY_ID_INVALID') this.forceHide();
    });
  }

  isConfirmationNeededOnClose() {
    if(!this.isCloseConfirmationNeeded) return;
    return import('@components/confirmationPopup').then(({default: confirmationPopup}) => confirmationPopup({descriptionLangKey: 'BotWebViewChangesMayNotBeSaved', button: {isDanger: true, langKey: 'BotWebViewCloseAnyway'}}));
  }
}
