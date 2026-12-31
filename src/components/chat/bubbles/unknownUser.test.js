import {describe, expect, it, vi} from 'vitest';

const mocks = vi.hoisted(() => ({
  commonChats: vi.fn(),
  renderAvatars: vi.fn(),
  toggleSidebar: vi.fn()
}));

vi.mock('@components/sidebarRight', () => ({
  default: {toggleSidebar: mocks.toggleSidebar}
}));
vi.mock('@components/peerTitle', () => ({
  default: class PeerTitle {
    constructor() {
      this.element = document.createElement('span');
      this.element.textContent = 'Alice';
    }
  }
}));
vi.mock('@components/stackedAvatars', () => ({
  default: class StackedAvatars {
    constructor() {
      this.container = document.createElement('div');
      this.container.classList.add('stacked-avatars');
    }

    render(peerIds) {
      mocks.renderAvatars(peerIds);
    }
  }
}));
vi.mock('@components/wrappers/customEmojiSimple', () => ({
  wrapAdaptiveCustomEmoji: () => ({
    container: document.createElement('span'),
    loadPromise: Promise.resolve()
  })
}));
vi.mock('@components/wrappers/wrapDuration', () => ({
  wrapFormattedDuration: () => document.createTextNode('recently')
}));
vi.mock('@helpers/date', () => ({
  monthsLocalized: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
}));
vi.mock('@helpers/formatDuration', () => ({default: () => []}));
vi.mock('@lib/langPack', () => {
  const translations = {
    'UnknownUserNotAContact': 'Not a contact',
    'UnknownUserPhoneNumber': 'Phone country',
    'UnknownUserRegistrationDate': 'Registration date',
    'UnknownUserSharedGroups': 'Shared groups',
    'UnknownUserUnofficial': 'Not an official account'
  };
  const i18n = (key, args = []) => {
    const element = document.createElement('span');
    element.classList.add('i18n');
    element.append(translations[key] ?? key, ...args);
    return element;
  };
  return {
    default: {
      countriesList: [{iso2: 'US', name: 'United States'}],
      getIsRTL: () => false
    },
    i18n
  };
});
vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({
  default: value => document.createTextNode(value)
}));
vi.mock('@lib/richTextProcessor/wrapRichText', () => ({
  default: value => document.createTextNode(value)
}));
vi.mock('@backend', () => ({
  default: {users: {getCommonChats: mocks.commonChats}}
}));
vi.mock('@lib/rootScope', () => ({
  default: {
    managers: {appUsersManager: {getCommonChats: mocks.commonChats}}
  }
}));
vi.mock('@vendor/emoji', () => ({getCountryEmoji: () => '🇺🇸'}));

import {
  createUnknownUserBubble,
  formatUnknownUserRegistrationDate,
  getUnknownUserCountryName
} from './unknownUser';

function createMiddleware() {
  const cleanups = [];
  const middleware = () => true;
  middleware.onClean = callback => cleanups.push(callback);
  return {
    clean: () => cleanups.splice(0).forEach(callback => callback()),
    middleware
  };
}

describe('native unknown-user bubble', () => {
  it('formats registration dates and country names from shared localization data', () => {
    expect(formatUnknownUserRegistrationDate('02.2024')).toMatch(/2024$/);
    expect(formatUnknownUserRegistrationDate('recently')).toBe('recently');
    expect(getUnknownUserCountryName('US')).toBeTruthy();
  });

  it('renders identity details and lazily fills common-chat avatars', async() => {
    const {clean, middleware} = createMiddleware();
    const peerId = {toUserId: () => 7};
    mocks.commonChats.mockResolvedValueOnce({
      chats: [{id: {toPeerId: () => -10}}, {id: {toPeerId: () => -11}}]
    });

    const host = document.createElement('div');
    host.append(createUnknownUserBubble({
      middleware,
      peerId,
      peerSettings: {phone_country: 'US', registration_month: '02.2024'},
      user: {pFlags: {}},
      userFull: {common_chats_count: 2}
    }));

    expect(host.textContent).toContain('Alice');
    expect(host.textContent).toContain('United States');
    expect(host.textContent).toContain('2024');
    expect(host.textContent).toContain('Not an official account');
    await vi.waitFor(() => expect(mocks.renderAvatars).toHaveBeenCalledWith([-10, -11]));

    host.querySelector('.stacked-avatars').parentElement.click();
    expect(mocks.toggleSidebar).toHaveBeenCalledWith(true);
    clean();
    host.querySelector('.stacked-avatars').parentElement.click();
    expect(mocks.toggleSidebar).toHaveBeenCalledOnce();
  });

  it('does not render a placeholder without server identity hints', () => {
    const {middleware} = createMiddleware();
    const fragment = createUnknownUserBubble({
      middleware,
      peerId: {toUserId: () => 7},
      peerSettings: {},
      user: {pFlags: {}},
      userFull: {}
    });

    expect(fragment.childNodes).toHaveLength(0);
  });
});
