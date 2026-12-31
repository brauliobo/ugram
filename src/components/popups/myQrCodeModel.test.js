import {describe, expect, it, vi} from 'vitest';
import {createMyQrCodeModel, darkenQrInkStops, pickThemeSettingsForBase, pickUsernameFontSize, resolveQrProfileUrl} from '@components/popups/myQrCodeModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

vi.mock('@config/state', () => ({
  DEFAULT_THEME: {
    _: 'theme',
    id: '',
    settings: [{
      _: 'themeSettings',
      base_theme: {_: 'baseThemeClassic'},
      wallpaper: {_: 'wallPaperNoFile', settings: {background_color: 0xffffff}}
    }]
  }
}));
vi.mock('@helpers/themeController', () => ({default: {isNight: () => false}}));
vi.mock('@lib/rootScope', () => ({default: {addEventListener() {}, managers: {}, myId: 1, removeEventListener() {}}}));

function peerId({chatId, user = false} = {}) {
  return {
    isUser: () => user,
    toChatId: () => chatId
  };
}

function settingsAdapter(initial = {qrCode: {selectedThemeId: ''}}) {
  let snapshot = structuredClone(initial);
  let listener;
  return {
    getSnapshot: () => structuredClone(snapshot),
    setPath: vi.fn((path, value) => {
      snapshot = {...snapshot, qrCode: {...snapshot.qrCode, [path.at(-1)]: value}};
      listener?.({settings: structuredClone(snapshot)});
    }),
    subscribe(value, lifecycle) {
      listener = value;
      lifecycle.onDispose(() => listener = undefined);
      return () => listener = undefined;
    }
  };
}

function eventSource() {
  const listeners = new Map();
  return {
    addEventListener: vi.fn((name, listener) => listeners.set(name, listener)),
    dispatch(name) {
      listeners.get(name)?.();
    },
    removeEventListener: vi.fn((name) => listeners.delete(name))
  };
}

describe('my QR code model', () => {
  it('resolves public, phone, channel, token, and explicit QR links', () => {
    const userId = peerId({user: true});
    const channelId = peerId({chatId: 77});
    expect(resolveQrProfileUrl({myId: userId, peer: {phone: '1555'}, peerId: userId, username: 'alice'})).toBe('https://t.me/alice');
    expect(resolveQrProfileUrl({myId: userId, peer: {phone: '1555'}, peerId: userId})).toBe('https://t.me/+1555');
    expect(resolveQrProfileUrl({myId: userId, peer: {}, peerId: channelId})).toBe('https://t.me/c/77');
    expect(resolveQrProfileUrl({contactTokenUrl: 'https://t.me/contact/token', myId: userId, peer: {}, peerId: userId})).toBe('https://t.me/contact/token');
    expect(resolveQrProfileUrl({myId: userId, overrideUrl: 'https://t.me/+invite', peer: {}, peerId: channelId})).toBe('https://t.me/+invite');
  });

  it('persists appearance, switches theme variants, exports a private contact token, and cleans subscriptions', async() => {
    const id = peerId({user: true});
    const settings = settingsAdapter();
    const events = eventSource();
    const day = {_: 'themeSettings', base_theme: {_: 'baseThemeClassic'}, wallpaper: {_: 'wallPaperNoFile', settings: {background_color: 0xffffff}}};
    const night = {_: 'themeSettings', base_theme: {_: 'baseThemeNight'}, wallpaper: {_: 'wallPaperNoFile', settings: {background_color: 0x111111}}};
    const theme = {_: 'theme', id: 9, settings: [day, night]};
    const model = createMyQrCodeModel({peer: {first_name: 'Ada', phone: '1555'}, peerId: id}, {
      eventSource: events,
      managers: ((__m) => { mockBackend({privacy: {...__m.appPrivacyManager}, settings: {...__m.appThemesManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appPrivacyManager: {getPrivacy: vi.fn(async() => [{_: 'privacyValueDisallowAll'}])},
        appThemesManager: {getThemes: vi.fn(async() => [theme])},
        appUsersManager: {exportContactToken: vi.fn(async() => ({url: 'https://t.me/contact/token'}))}
      }),
      myId: id,
      settingsAdapter: settings,
      themeController: {isNight: () => false}
    });
    await model.load();
    expect(model.getSnapshot().profileUrl).toBe('https://t.me/contact/token');
    model.setSelectedTheme(theme);
    model.setNightMode(true);
    expect(model.getSnapshot().baseTheme).toBe('baseThemeNight');
    expect(model.getSnapshot().activeWallPaper.wallPaper).toBe(night.wallpaper);
    expect(settings.setPath).toHaveBeenCalledWith(['qrCode', 'selectedThemeId'], '9');
    expect(settings.setPath).toHaveBeenCalledWith(['qrCode', 'nightMode'], true);
    model.dispose();
    expect(events.removeEventListener).toHaveBeenCalledWith('theme_changed', expect.any(Function));
  });

  it('keeps official identity sizing buckets and scannable ink contrast', () => {
    expect(pickUsernameFontSize('short')).toBe(24);
    expect(pickUsernameFontSize('twelve-chars')).toBe(22);
    expect(pickUsernameFontSize('a-very-long-username')).toBe(16);
    expect(darkenQrInkStops(['#ffffff'])[0]).not.toBe('#ffffff');
    expect(pickThemeSettingsForBase({settings: [{base_theme: {_: 'baseThemeClassic'}}]}, 'baseThemeNight')).toEqual({base_theme: {_: 'baseThemeClassic'}});
  });
});
