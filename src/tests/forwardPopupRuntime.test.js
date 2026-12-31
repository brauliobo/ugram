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

vi.mock('@components/wrappers/messageActionTextNewUnsafe', () => ({
  wrapTopicIcon: vi.fn(async({topic}) => {
    const icon = document.createElement('span');
    icon.className = 'topic-icon';
    icon.dataset.topicId = String(topic?.id ?? '');
    icon.dataset.iconEmojiId = String(topic?.icon_emoji_id ?? '');
    icon.dataset.iconColor = String(topic?.icon_color ?? '');
    return icon;
  })
}));

vi.mock('@lib/apiManagerProxy', () => ({
  default: {
    getPeer: (peerId) => ({
      _: peerId > 0 ? 'user' : 'channel',
      id: Math.abs(peerId),
      first_name: peerId > 0 ? `User ${peerId}` : undefined,
      title: peerId < 0 ? `Chat ${Math.abs(peerId)}` : undefined,
      pFlags: peerId === -7007 ? {forum: true} : {}
    }),
    isBotforum: () => false,
    isForum: (peerId) => peerId === -7007
  }
}));

import rootScope from '@lib/rootScope';
import showForwardPopup from '@components/popups/forward';
import '@helpers/peerIdPolyfill';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('showForwardPopup runtime mount', () => {
  let origManagers;
  let origMyId;
  let consoleErrorSpy;

  beforeEach(() => {
    document.body.replaceChildren();
    origManagers = rootScope.managers;
    origMyId = rootScope.myId;
    rootScope.myId = 1001;
    rootScope.managers = ((__m) => { mockBackend({session: {...__m.apiManager, ...(__m.apiManager?.getBaseDcId ? {getPrimaryEndpointId: __m.apiManager.getBaseDcId} : {})}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, peers: {...__m.appPeersManager, ...(__m.appPeersManager?.getInputPeerById ? {resolvePeerRef: __m.appPeersManager.getInputPeerById} : {}), ...(__m.appPeersManager?.getOutputPeer ? {resolveOutputPeer: __m.appPeersManager.getOutputPeer} : {})}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, dialogs: {...__m.dialogsStorage}}); return __m; })({
      apiManager: {
        getConfig: vi.fn(async() => ({message_length_max: 4096}))
      },
      appMessagesManager: {
        canSendToPeer: vi.fn(async() => true),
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
        getDialogs: vi.fn(async({filterId}) => {
          if(filterId === 0) {
            return {
              dialogs: [
                {peerId: 1001, index_0: 300},
                {peerId: -5005, index_0: 200},
                {peerId: -7007, index_0: 150}
              ],
              isEnd: true
            };
          }
          if(filterId === -7007) {
            return {
              dialogs: [
                {id: 1, title: 'General', icon_color: 0x6fb9f0},
                {id: 42, title: 'Memes', icon_emoji_id: '531234567890', icon_color: 0xffd67e}
              ],
              isEnd: true
            };
          }
          return {dialogs: [], isEnd: true};
        })
      }
    });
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

  it('renders real topic icons via TopicIcon in Choose a topic mode', async() => {
    await showForwardPopup({'-9001': [10]});
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    const popup = document.querySelector('[data-testid="forward-share-popup"]');
    const forumRecipient = popup.querySelector('[data-testid="forward-recipient--7007"]');
    expect(forumRecipient).not.toBeNull();

    forumRecipient.click();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await nextTick();

    const topicList = popup.querySelector('[data-testid="forward-topic-list"]');
    expect(topicList).not.toBeNull();

    const topicIcons = topicList.querySelectorAll('.ugram-topic-icon-host .topic-icon');
    expect(topicIcons).toHaveLength(2);
    expect(topicIcons[0].dataset.topicId).toBe('1');
    expect(topicIcons[1].dataset.topicId).toBe('42');
    expect(topicIcons[1].dataset.iconEmojiId).toBe('531234567890');

    popup.querySelector('.popup-close')?.click();
  });
});
