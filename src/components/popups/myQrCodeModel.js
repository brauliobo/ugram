import {DEFAULT_THEME} from '@config/state';
import {darkenToMaxLuminance, getWallPaperColors} from '@helpers/color';
import {buildTelegramUserQrUrl} from '@helpers/qrCode/paintQrCode';
import themeController from '@helpers/themeController';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import rootScope from '@lib/rootScope';
import backend from '@backend';
import {BaseThemeKind, PrivacyRuleKind} from '@backend/model';

export const QR_SIZE = 220;
export const AVATAR_SIZE = 100;
export const QR_INK_MAX_LUMINANCE = .18;

const CARD_WIDTH = 300;
const CARD_HEIGHT = 330;
const CARD_RADIUS = 42;
const AVATAR_RADIUS = AVATAR_SIZE / 2;
const AVATAR_OVERHANG = Math.floor(AVATAR_SIZE * .7);
const DISPLAY_WIDTH = 376;
const DISPLAY_CARD_Y = 40 + AVATAR_OVERHANG;
const EXPORT_WIDTH = 390;
const EXPORT_HEIGHT = 844;
const EXPORT_CARD_Y = Math.floor((EXPORT_HEIGHT - CARD_HEIGHT) / 2);

export const DISPLAY_LAYOUT = Object.freeze({
  canvasW: DISPLAY_WIDTH,
  canvasH: DISPLAY_CARD_Y + CARD_HEIGHT + 32,
  dpr: 2,
  cardX: (DISPLAY_WIDTH - CARD_WIDTH) / 2,
  cardY: DISPLAY_CARD_Y,
  cardW: CARD_WIDTH,
  cardH: CARD_HEIGHT,
  cardR: CARD_RADIUS,
  avatarCx: DISPLAY_WIDTH / 2,
  avatarCy: DISPLAY_CARD_Y - AVATAR_OVERHANG + AVATAR_RADIUS,
  qrX: (DISPLAY_WIDTH - QR_SIZE) / 2,
  qrY: DISPLAY_CARD_Y + 50,
  qrSize: QR_SIZE,
  usernameY: DISPLAY_CARD_Y + 50 + QR_SIZE + 20
});

export const EXPORT_LAYOUT = Object.freeze({
  canvasW: EXPORT_WIDTH,
  canvasH: EXPORT_HEIGHT,
  dpr: 3,
  cardX: (EXPORT_WIDTH - CARD_WIDTH) / 2,
  cardY: EXPORT_CARD_Y,
  cardW: CARD_WIDTH,
  cardH: CARD_HEIGHT,
  cardR: CARD_RADIUS,
  avatarCx: EXPORT_WIDTH / 2,
  avatarCy: EXPORT_CARD_Y - AVATAR_OVERHANG + AVATAR_RADIUS,
  qrX: (EXPORT_WIDTH - QR_SIZE) / 2,
  qrY: EXPORT_CARD_Y + 50,
  qrSize: QR_SIZE,
  usernameY: EXPORT_CARD_Y + 50 + QR_SIZE + 20
});

const BASE_THEME_TO_KIND = {
  baseThemeClassic: BaseThemeKind.CLASSIC,
  baseThemeDay: BaseThemeKind.DAY,
  baseThemeNight: BaseThemeKind.NIGHT,
  baseThemeTinted: BaseThemeKind.TINTED,
  baseThemeArctic: BaseThemeKind.ARCTIC
};

export function pickThemeSettingsForBase(theme, baseTheme) {
  if(!theme?.settings?.length)
    return undefined;
  const targetKind = BASE_THEME_TO_KIND[baseTheme] || baseTheme;
  return theme.settings.find((settings) => backend.model.wallpaper.baseThemeKind(settings.base_theme) === targetKind) || theme.settings[0];
}

export function darkenQrInkStops(stops) {
  return stops.map((stop) => darkenToMaxLuminance(stop, QR_INK_MAX_LUMINANCE));
}

export function pickUsernameFontSize(text) {
  if(text.length >= 18)
    return 16;
  if(text.length >= 12)
    return 22;
  return 24;
}

export function resolveQrProfileUrl({contactTokenUrl, myId, overrideUrl, peer, peerId, username}) {
  if(overrideUrl)
    return overrideUrl;
  if(contactTokenUrl)
    return contactTokenUrl;
  if(username)
    return buildTelegramUserQrUrl(username);
  if(peerId === myId || peerId.isUser())
    return `https://t.me/+${peer.phone || ''}`;
  return `https://t.me/c/${peerId.toChatId()}`;
}

function initialSettings(settingsAdapter, theme) {
  const qrCode = settingsAdapter.getSnapshot().qrCode || {};
  return {
    nightMode: qrCode.nightMode ?? theme.isNight(),
    selectedThemeId: qrCode.selectedThemeId ?? ''
  };
}

function resolveActiveTheme(themes, selectedThemeId, baseTheme) {
  const theme = selectedThemeId ?
    themes.find((item) => String(item.id ?? '') === selectedThemeId) || DEFAULT_THEME :
    DEFAULT_THEME;
  const settings = pickThemeSettingsForBase(theme, baseTheme);
  return {
    theme,
    wallPaper: settings?.wallpaper,
    wallpaperStops: getWallPaperColors(settings?.wallpaper)
  };
}

export function createMyQrCodeModel(options, dependencies = {}) {
  const lifecycle = createAdapterLifecycle();
  const eventSource = dependencies.eventSource || rootScope;
  const settingsAdapter = dependencies.settingsAdapter || createAppSettingsContract();
  const theme = dependencies.themeController || themeController;
  const myId = dependencies.myId ?? backend.session.peekMyId();
  const username = backend.model.peer.activeUsernames(options.peer)[0];
  const savedSettings = initialSettings(settingsAdapter, theme);
  const listeners = new Set();
  let disposed = false;
  let themes = [];
  let contactTokenUrl;
  let nightMode = savedSettings.nightMode;
  let selectedThemeId = savedSettings.selectedThemeId;

  function buildSnapshot() {
    const baseTheme = nightMode ? 'baseThemeNight' : 'baseThemeClassic';
    return {
      activeWallPaper: resolveActiveTheme(themes, selectedThemeId, baseTheme),
      baseTheme,
      nightMode,
      peer: options.peer,
      peerId: options.peerId,
      profileUrl: resolveQrProfileUrl({
        contactTokenUrl,
        myId,
        overrideUrl: options.url,
        peer: options.peer,
        peerId: options.peerId,
        username
      }),
      selectedThemeId,
      username
    };
  }

  let snapshot = buildSnapshot();

  function publish() {
    if(disposed)
      return;
    snapshot = buildSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  }

  async function loadContactToken() {
    if(options.peerId !== myId || username)
      return;
    try {
      const rules = await backend.privacy.getPrivacy('inputPrivacyKeyAddedByPhone');
      if(rules.some((rule) => backend.model.privacy.ruleKind(rule) === PrivacyRuleKind.ALLOW_ALL))
        return;
      const token = await backend.users.exportContactToken();
      if(!disposed && token?.url) {
        contactTokenUrl = token.url;
        publish();
      }
    } catch {
      // The existing public phone link remains valid when token export is unavailable.
    }
  }

  async function load() {
    const loadThemes = backend.settings.getThemes().then((loadedThemes) => {
      if(!disposed) {
        themes = loadedThemes || [];
        publish();
      }
    });
    await Promise.all([loadThemes, loadContactToken()]);
  }

  function applySettings(settings) {
    const qrCode = settings.qrCode || {};
    nightMode = qrCode.nightMode ?? theme.isNight();
    selectedThemeId = qrCode.selectedThemeId ?? '';
    publish();
  }

  settingsAdapter.subscribe(({settings}) => applySettings(settings), lifecycle);
  const onThemeChanged = () => {
    const settings = settingsAdapter.getSnapshot().qrCode || {};
    if(settings.nightMode === undefined) {
      nightMode = theme.isNight();
      publish();
    }
  };
  eventSource.addEventListener('theme_changed', onThemeChanged);
  lifecycle.onDispose(() => eventSource.removeEventListener('theme_changed', onThemeChanged));

  return {
    dispose() {
      if(disposed)
        return;
      disposed = true;
      lifecycle.dispose();
      listeners.clear();
    },
    getSnapshot: () => snapshot,
    load,
    setNightMode(value) {
      nightMode = !!value;
      settingsAdapter.setPath(['qrCode', 'nightMode'], nightMode);
      publish();
    },
    setSelectedTheme(themeValue) {
      selectedThemeId = String(themeValue?.id ?? '');
      settingsAdapter.setPath(['qrCode', 'selectedThemeId'], selectedThemeId);
      publish();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}
