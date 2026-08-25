import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';

const mocks = vi.hoisted(() => ({
  peers: {},
  lastPopup: undefined,
  setInnerPeer: vi.fn()
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => mocks.peers[peerId]
  }
}));

vi.mock('@lib/appImManager', () => ({
  default: {
    setInnerPeer: mocks.setInnerPeer
  }
}));

vi.mock('@lib/langPack', () => ({
  i18n: (key, args) => document.createTextNode(args?.length ? `${key}:${args.join(',')}` : key)
}));

vi.mock('@components/avatarNew', () => ({
  AvatarNew: (props) => {
    const element = document.createElement('span');
    element.dataset.testid = 'private-chat-avatar';
    element.dataset.peerId = String(props.peerId);
    return {element, dispose: vi.fn()};
  }
}));

vi.mock('@components/icon', () => ({
  default: (name, className) => {
    const element = document.createElement('span');
    element.dataset.icon = name;
    element.className = className || '';
    return element;
  }
}));

vi.mock('@components/mediaHeader', () => {
  const MediaHeader = (props = {}) => {
    const element = document.createElement('div');
    element.dataset.testid = 'media-header';
    if(props.children) element.append(props.children);
    return element;
  };
  MediaHeader.Sticker = (props = {}) => {
    const element = document.createElement('div');
    element.dataset.testid = 'media-header-sticker';
    if(props.element) element.append(props.element);
    return element;
  };
  MediaHeader.Title = (props = {}) => {
    const element = document.createElement('div');
    element.dataset.testid = 'media-header-title';
    if(props.children) element.append(props.children);
    return element;
  };
  MediaHeader.Subtitle = (props = {}) => {
    const element = document.createElement('div');
    element.dataset.testid = 'media-header-subtitle';
    if(props.children) element.append(props.children);
    return element;
  };
  return {default: MediaHeader};
});

vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: () => Promise.resolve('Private Channel')
}));

vi.mock('@helpers/dom/clickEvent', () => ({
  attachClickEvent: (element, callback) => element.addEventListener('click', callback)
}));

vi.mock('@components/popups', () => {
  class PopupElement {
    static createPopup(Constructor, ...args) {
      const popup = new Constructor(...args);
      mocks.lastPopup = popup;
      return popup;
    }

    constructor() {
      mocks.lastPopup = this;
      this.element = document.createElement('div');
      this.header = document.createElement('div');
      this.body = document.createElement('div');
      this.footer = document.createElement('div');
      this.middlewareHelper = {get: () => ({onDestroy: vi.fn()})};
      this.hidden = false;
    }

    show() {
      this.shown = true;
      return this;
    }

    hide() {
      this.hidden = true;
    }
  }
  return {default: PopupElement};
});

vi.mock('@components/popups/index.js', () => {
  class PopupElement {
    static createPopup(Constructor, ...args) {
      const popup = new Constructor(...args);
      mocks.lastPopup = popup;
      return popup;
    }

    constructor() {
      mocks.lastPopup = this;
      this.element = document.createElement('div');
      this.header = document.createElement('div');
      this.body = document.createElement('div');
      this.footer = document.createElement('div');
      this.middlewareHelper = {get: () => ({onDestroy: vi.fn()})};
      this.hidden = false;
    }

    show() {
      this.shown = true;
      return this;
    }

    hide() {
      this.hidden = true;
    }
  }
  return {default: PopupElement};
});

import showCommunityPrivateChat from '@components/popups/communityPrivateChat';

const channelId = 10;
const peerId = channelId.toPeerId(true);

describe('community private chat native popup', () => {
  beforeEach(() => {
    mocks.lastPopup = undefined;
    mocks.setInnerPeer.mockClear();
    mocks.peers = {
      [peerId]: {
        _: 'channel',
        id: channelId,
        pFlags: {broadcast: true}
      }
    };
  });

  afterEach(() => document.body.replaceChildren());

  it('keeps the channel actions and close callback contract', async() => {
    const close = showCommunityPrivateChat({
      peerId,
      requestedByPeerId: 20,
      memberCount: 42,
      canOpenChat: true
    });
    await Promise.resolve();
    const popup = mocks.lastPopup;
    expect(typeof close).toBe('function');
    expect(popup.shown).toBe(true);
    expect(popup.body.textContent).toContain('Private Channel');
    expect(popup.body.textContent).toContain('Subscribers:42');
    expect(popup.body.querySelector('[data-testid="media-header"]')).not.toBeNull();
    expect(popup.body.querySelector('[data-icon="eye2"]')).not.toBeNull();
    const buttons = [...popup.footer.querySelectorAll('button')];
    expect(buttons.map((button) => button.textContent)).toEqual([
      'OpenChannel2',
      'Community.MessageChannelOwner'
    ]);
    buttons[0].click();
    expect(mocks.setInnerPeer).toHaveBeenCalledWith({peerId});
    close();
    expect(popup.hidden).toBe(true);
  });

  it('uses the group wording and omits inaccessible open-chat action', async() => {
    mocks.peers[peerId].pFlags = {};
    const close = showCommunityPrivateChat({peerId, requestedByPeerId: 20, canOpenChat: false});
    await Promise.resolve();
    const buttons = [...mocks.lastPopup.footer.querySelectorAll('button')];
    expect(buttons.map((button) => button.textContent)).toEqual(['Community.MessageOwner']);
    expect(mocks.lastPopup.body.textContent).toContain('Community.PrivateChatInfo');
  });
});
