import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {nextTick} from 'vue';

vi.hoisted(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches: false,
    media: '',
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {}
  })));
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    removeEventListener() {}
    postMessage() {}
    terminate() {}
  });
  vi.stubGlobal('SharedWorker', class SharedWorker {
    constructor() {
      this.port = {
        addEventListener() {},
        removeEventListener() {},
        postMessage() {},
        start() {}
      };
    }
    addEventListener() {}
  });
});

vi.mock('@lib/langPack', () => {
  const I18n = {
    format: (key, _plain, args) => args?.length ? `${key}:${args.join(',')}` : key,
    getSnapshot: () => ({isRTL: false}),
    subscribe: () => () => {},
    weakMap: new WeakMap(),
    IntlElement: class IntlElement {
      constructor({key} = {}) {
        this.element = document.createElement('span');
        this.element.textContent = key || '';
      }
      compareAndUpdate() {}
    }
  };
  const i18n = (key) => {
    const span = document.createElement('span');
    span.textContent = key;
    return span;
  };
  return {default: I18n, I18n, i18n, join: (arr) => arr};
});

vi.mock('@components/vueTabs/SessionAvatar.vue', () => ({
  default: {
    name: 'SessionAvatarStub',
    props: ['peerId', 'size', 'middleware'],
    render: () => null
  }
}));

vi.mock('@components/inputFieldAnimated', () => ({
  default: class MockInputFieldAnimated {
    constructor() {
      this.input = document.createElement('div');
      this.input.className = 'input-field-input';
      this.inputFake = document.createElement('div');
      this.inputFake.className = 'input-field-input';
      this.placeholder = document.createElement('span');
    }
  }
}));

vi.mock('@components/chat/sendContextMenu', () => ({
  default: class MockSendMenu {
    setPeerParams() {}
  }
}));

vi.mock('@stores/appState', async(importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAppConfig: () => ({freeze_appeal_url: 'https://t.me/spambot'}),
    useIsFrozen: () => false
  };
});

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => ({
      _: peerId > 0 ? 'user' : 'channel',
      id: Math.abs(peerId),
      first_name: peerId > 0 ? `User ${peerId}` : undefined,
      title: peerId < 0 ? `Chat ${Math.abs(peerId)}` : undefined,
      pFlags: {}
    }),
    isBotforum: () => false,
    isForum: () => false
  }
}));

import rootScope from '@lib/rootScope';
import showForwardPopup from '@components/popups/forward';
import '@helpers/peerIdPolyfill';

describe('showForwardPopup runtime mount', () => {
  let origManagers;
  let origMyId;
  let consoleErrorSpy;

  beforeEach(() => {
    document.body.replaceChildren();
    origManagers = rootScope.managers;
    origMyId = rootScope.myId;
    rootScope.myId = 1001;
    rootScope.managers = {
      apiManager: {
        getConfig: vi.fn(async() => ({message_length_max: 4096}))
      },
      appMessagesManager: {
        getMessageByPeer: vi.fn(async() => ({_: 'message', id: 10, message: 'hello', pFlags: {post: true}}))
      },
      appPeersManager: {
        getPeerUsername: vi.fn(async() => 'example'),
        canManageDirectMessages: vi.fn(async() => false),
        isMonoforum: vi.fn(async() => false)
      },
      appUsersManager: {
        getContactsPeerIds: vi.fn(async() => [2002]),
        searchContacts: vi.fn(async() => ({my_results: [], results: []}))
      },
      dialogsStorage: {
        getDialogs: vi.fn(async({filterId}) => filterId === 0 ? {
          dialogs: [
            {peerId: 1001, index_0: 300},
            {peerId: -5005, index_0: 200}
          ],
          isEnd: true
        } : {dialogs: [], isEnd: true})
      }
    };
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    rootScope.managers = origManagers;
    rootScope.myId = origMyId;
    document.body.replaceChildren();
  });

  it('mounts without TDZ ReferenceError, renders recipients and footer, and updates selection state', async() => {
    await showForwardPopup({'-9001': [10]});
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    // Must not log ReferenceError (e.g. Cannot access 'handle' before initialization)
    expect(consoleErrorSpy).not.toHaveBeenCalled();

    const popup = document.querySelector('[data-testid="forward-share-popup"]');
    expect(popup).not.toBeNull();

    const recipients = popup.querySelectorAll('[data-testid="forward-share-recipient-list"] .popup-forward-recipient');
    expect(recipients.length).toBeGreaterThanOrEqual(2);

    // Footer mounted with CopyShareLink button visible initially (post message)
    const footerContent = popup.querySelector('.popup-forward-footer-content');
    expect(footerContent).not.toBeNull();

    // Selecting a recipient updates aria-selected and enables Send button
    const firstRecipient = recipients[0];
    firstRecipient.click();
    await nextTick();
    expect(firstRecipient.getAttribute('aria-selected')).toBe('true');

    const sendBtn = popup.querySelector('.simple-message-input-confirm');
    expect(sendBtn).not.toBeNull();
    expect(sendBtn.disabled).toBe(false);

    // Close cleanly
    popup.querySelector('.popup-close')?.click();
  });
});
