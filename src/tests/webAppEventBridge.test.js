import EventListenerBase from '@helpers/eventListenerBase';
import ListenerSetter from '@helpers/listenerSetter';
import {attachWebAppEventBridge} from '@components/webAppHandlers';
import {mockBackend} from '@/tests/helpers/mockBackend';

const mocks = vi.hoisted(() => {
  class SimpleEmitter {
    constructor() {
      this._listeners = new Map();
    }

    addEventListener(name, callback) {
      let set = this._listeners.get(name);
      if(!set) {
        set = new Set();
        this._listeners.set(name, set);
      }
      set.add(callback);
    }

    dispatchEvent(name, ...args) {
      const set = this._listeners.get(name);
      if(!set) return;
      for(const cb of [...set]) cb(...args);
    }
  }

  const popupInstances = [];
  const permissionInstances = [];
  const preparedInstances = [];
  const paymentInstances = [];
  const toastNew = vi.fn();
  const safeWindowOpen = vi.fn();
  const showPickUser3Popup = vi.fn();
  const openStoryAuthoring = vi.fn();
  const downloadToDisc = vi.fn();
  const premiumShow = vi.fn();
  const sidebarToggle = vi.fn();
  const appImManager = {
    chat: {peerId: 9001, threadId: 42},
    setInnerPeer: vi.fn(async() => undefined),
    openUrl: vi.fn()
  };

  class MockPopup extends SimpleEmitter {
    constructor(className, options) {
      super();
      this.className = className;
      this.options = options;
      this.shown = false;
      popupInstances.push(this);
    }

    show() {
      this.shown = true;
      return this;
    }

    hide() {
      this.dispatchEvent('close');
    }

    clickButton(index) {
      this.options.buttons[index]?.callback?.();
      this.hide();
    }
  }

  class MockPermissionPopup extends SimpleEmitter {
    constructor(options, kind) {
      super();
      this.options = options;
      this.kind = kind;
      permissionInstances.push(this);
    }

    finish(value) {
      this.dispatchEvent('finish', value);
    }
  }

  class MockPreparedPopup extends SimpleEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.shown = false;
      preparedInstances.push(this);
    }

    show() {
      this.shown = true;
      return this;
    }

    finish(error) {
      this.dispatchEvent('finish', error);
    }
  }

  class MockPaymentPopup extends SimpleEmitter {
    constructor(options) {
      super();
      this.options = options;
      paymentInstances.push(this);
    }

    finish(status) {
      this.dispatchEvent('finish', status);
    }
  }

  return {
    popupInstances,
    permissionInstances,
    preparedInstances,
    paymentInstances,
    toastNew,
    safeWindowOpen,
    showPickUser3Popup,
    openStoryAuthoring,
    downloadToDisc,
    premiumShow,
    sidebarToggle,
    appImManager,
    MockPopup,
    MockPermissionPopup,
    MockPreparedPopup,
    MockPaymentPopup,
    paymentCreate: vi.fn(async(options) => new MockPaymentPopup(options))
  };
});

vi.mock('@components/popups', () => ({
  default: {
    createPopup: vi.fn((_PopupClass, className, options) => new mocks.MockPopup(className, options))
  }
}));

vi.mock('@components/popups/peer', () => ({
  default: class MockPopupPeer {}
}));

vi.mock('@components/popups/payment', () => ({
  default: {
    create: mocks.paymentCreate
  }
}));

vi.mock('@components/popups/premium', () => ({
  default: {
    show: mocks.premiumShow
  }
}));

vi.mock('@components/popups/webAppPermission', () => ({
  PopupWebAppWriteAccess: class extends mocks.MockPermissionPopup {
    constructor(options) {
      super(options, 'write_access');
    }
  },
  PopupWebAppPhoneAccess: class extends mocks.MockPermissionPopup {
    constructor(options) {
      super(options, 'phone');
    }
  }
}));

vi.mock('@components/popups/webAppEmojiStatusAccess', () => ({
  default: class extends mocks.MockPermissionPopup {
    constructor(options) {
      super(options, 'emoji');
    }
  }
}));

vi.mock('@components/popups/webAppLocationAccess', () => ({
  default: class extends mocks.MockPermissionPopup {
    constructor(options) {
      super(options, 'location');
    }
  }
}));

vi.mock('@components/popups/webAppPreparedMessage', () => ({
  default: mocks.MockPreparedPopup
}));

vi.mock('@components/popups/pickUser', () => ({
  showPickUser3Popup: mocks.showPickUser3Popup
}));

vi.mock('@components/stories/storyAuthoring', () => ({
  openStoryAuthoring: mocks.openStoryAuthoring
}));

vi.mock('@components/sidebarRight', () => ({
  default: {
    toggleSidebar: mocks.sidebarToggle
  }
}));

vi.mock('@components/toast', () => ({
  toastNew: mocks.toastNew
}));

vi.mock('@components/wrappers/getPeerTitle', () => ({
  default: vi.fn(async() => 'Test Bot')
}));

vi.mock('@components/wrappers/peerTitle', () => ({
  default: vi.fn(async() => document.createTextNode('Test Bot'))
}));

vi.mock('@helpers/dom/safeWindowOpen', () => ({
  default: mocks.safeWindowOpen
}));

vi.mock('@lib/appDownloadManager', () => ({
  default: {
    downloadToDisc: mocks.downloadToDisc
  }
}));

vi.mock('@lib/appImManagerInstance', () => ({
  appImManager: mocks.appImManager
}));

vi.mock('@lib/richTextProcessor/wrapEmojiText', () => ({
  default: vi.fn((text) => document.createTextNode(String(text || '')))
}));

vi.mock('@lib/rootScope', () => ({
  default: {
    myId: 12345
  }
}));

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function createHarness(overrides = {}) {
  const events = [];
  const telegramWebView = new EventListenerBase(false);
  telegramWebView.lastDispatchedWebViewEvent = undefined;
  telegramWebView.dispatchWebViewEvent = vi.fn((eventType, eventData) => {
    if(telegramWebView.lastDispatchedWebViewEvent?.type !== eventType) {
      telegramWebView.lastDispatchedWebViewEvent = {type: eventType, count: 0};
    }
    ++telegramWebView.lastDispatchedWebViewEvent.count;
    events.push({eventType, eventData});
  });

  const body = document.createElement('div');
  const listenerSetter = new ListenerSetter();
  const managers = ((__m) => { mockBackend({bots: {...__m.appAttachMenuBotsManager, ...__m.appBotsManager, ...__m.appInlineBotsManager}, payments: {...__m.appPaymentsManager, ...(__m.appPaymentsManager?.getInputInvoiceByPeerId ? {resolveInvoiceByPeer: __m.appPaymentsManager.getInputInvoiceByPeerId} : {}), ...(__m.appPaymentsManager?.getInputInvoiceBySlug ? {resolveInvoiceBySlug: __m.appPaymentsManager.getInputInvoiceBySlug} : {})}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}, profile: {...__m.appProfileManager}, stickers: {...__m.appStickersManager, ...__m.appEmojiManager}, users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}, stories: {...__m.appStoriesManager, ...(__m.appStoriesManager?.report ? {reportStory: __m.appStoriesManager.report} : {}), ...(__m.appStoriesManager?.togglePinned ? {togglePinnedStory: __m.appStoriesManager.togglePinned} : {}), ...(__m.appStoriesManager?.togglePinnedToTop ? {toggleStoryPinnedToTop: __m.appStoriesManager.togglePinnedToTop} : {})}, session: {...__m.rootScope}}); return __m; })({
    appAttachMenuBotsManager: {
      invokeWebViewCustomMethod: vi.fn(async() => ({_: 'dataJSON', data: JSON.stringify({key1: 'value1'})})),
      sendWebViewData: vi.fn(async() => undefined)
    },
    appPaymentsManager: {
      getInputInvoiceBySlug: vi.fn(async(slug) => ({_: 'inputInvoiceSlug', slug}))
    },
    appBotsManager: {
      canSendMessage: vi.fn(async() => false),
      allowSendMessage: vi.fn(async() => true),
      toggleEmojiStatusPermission: vi.fn(async() => true),
      readBotInternalStorage: vi.fn(async() => undefined),
      writeBotInternalStorage: vi.fn(async() => undefined),
      writeBotDeviceStorage: vi.fn(async() => null),
      readBotDeviceStorage: vi.fn(async() => 'stored'),
      clearBotDeviceStorage: vi.fn(async() => undefined),
      getPreparedMessage: vi.fn(async() => ({query_id: 'q1', result: {id: 'r1'}, peer_types: []})),
      checkBotDownloadFileParams: vi.fn(async() => true)
    },
    appMessagesManager: {
      unblockBot: vi.fn(async() => undefined),
      sendContact: vi.fn(async() => undefined)
    },
    appProfileManager: {
      getCachedFullUser: vi.fn(async() => ({pFlags: {}})),
      getProfile: vi.fn(async() => ({pFlags: {}}))
    },
    appStickersManager: {
      getLocalStickerSet: vi.fn(async() => ({documents: []}))
    },
    appEmojiManager: {
      getCustomEmojiDocument: vi.fn(async(id) => ({id}))
    },
    appUsersManager: {
      getUser: vi.fn(async() => ({id: 777, bot_inline_placeholder: 'Search...'})),
      updateEmojiStatus: vi.fn(async() => undefined)
    },
    appInlineBotsManager: {
      switchInlineQuery: vi.fn()
    },
    appStoriesManager: {
      sendStory: vi.fn(async() => ({_: 'updates'}))
    },
    rootScope: {
      getPremium: vi.fn(async() => true)
    }
  });

  const webApp = {
    body,
    listenerSetter,
    telegramWebView,
    managers,
    destroyed: false,
    forceHide: vi.fn(),
    attachMenuBot: undefined,
    webViewOptions: {
      botId: 777,
      isSimpleWebView: true,
      buttonText: 'Send Data'
    },
    ...overrides
  };

  const cleanup = attachWebAppEventBridge(webApp);
  return {
    webApp,
    events,
    managers,
    emit: (eventType, eventData) => telegramWebView.dispatchEvent(eventType, eventData),
    cleanup: () => {
      cleanup();
      listenerSetter.removeAll();
    }
  };
}

describe('WebApp Bot API 7.x-9.x event bridge', () => {
  const cleanups = [];

  beforeEach(() => {
    mocks.popupInstances.length = 0;
    mocks.permissionInstances.length = 0;
    mocks.preparedInstances.length = 0;
    mocks.paymentInstances.length = 0;
    vi.clearAllMocks();
    mocks.appImManager.chat = {peerId: 9001, threadId: 42};
    mocks.downloadToDisc.mockResolvedValue(undefined);
    mocks.openStoryAuthoring.mockResolvedValue({_: 'updates'});
  });

  afterEach(() => {
    while(cleanups.length) cleanups.pop()();
    vi.restoreAllMocks();
  });

  function setup(overrides) {
    const harness = createHarness(overrides);
    cleanups.push(harness.cleanup);
    return harness;
  }

  test('1. web_app_invoke_custom_method routes Cloud Storage calls and handles errors', async() => {
    const {emit, events, managers} = setup();
    emit('web_app_invoke_custom_method', {
      req_id: 'req-1',
      method: 'getStorageValues',
      params: {keys: ['key1']}
    });
    await flushMicrotasks();

    expect(managers.appAttachMenuBotsManager.invokeWebViewCustomMethod).toHaveBeenCalledWith(
      777,
      'getStorageValues',
      {keys: ['key1']}
    );
    expect(events[0]).toEqual({
      eventType: 'custom_method_invoked',
      eventData: {req_id: 'req-1', result: {key1: 'value1'}}
    });

    managers.appAttachMenuBotsManager.invokeWebViewCustomMethod.mockRejectedValueOnce({type: 'BOT_METHOD_INVALID'});
    emit('web_app_invoke_custom_method', {
      req_id: 'req-2',
      method: 'saveStorageValue',
      params: {key: 'k', value: 'v'}
    });
    await flushMicrotasks();

    expect(events[1]).toEqual({
      eventType: 'custom_method_invoked',
      eventData: {req_id: 'req-2', error: 'BOT_METHOD_INVALID'}
    });
  });

  test('2. web_app_open_invoice opens PopupPayment and posts invoice_closed statuses', async() => {
    const {emit, events, managers} = setup();
    for(const status of ['paid', 'cancelled', 'failed', 'pending']) {
      emit('web_app_open_invoice', {slug: `slug-${status}`});
      await flushMicrotasks();
      const payment = mocks.paymentInstances.at(-1);
      payment.finish(status);
    }

    expect(managers.appPaymentsManager.getInputInvoiceBySlug).toHaveBeenCalledWith('slug-paid');
    expect(mocks.paymentCreate).toHaveBeenCalledWith({
      inputInvoice: {_: 'inputInvoiceSlug', slug: 'slug-paid'}
    });
    expect(events).toEqual([
      {eventType: 'invoice_closed', eventData: {slug: 'slug-paid', status: 'paid'}},
      {eventType: 'invoice_closed', eventData: {slug: 'slug-cancelled', status: 'cancelled'}},
      {eventType: 'invoice_closed', eventData: {slug: 'slug-failed', status: 'failed'}},
      {eventType: 'invoice_closed', eventData: {slug: 'slug-pending', status: 'pending'}}
    ]);

    mocks.paymentCreate.mockRejectedValueOnce({type: 'SLUG_INVALID'});
    emit('web_app_open_invoice', {slug: 'bad-slug'});
    await flushMicrotasks();
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'PaymentInvoiceLinkInvalid'});
    expect(events.at(-1)).toEqual({
      eventType: 'invoice_closed',
      eventData: {slug: 'bad-slug', status: 'failed'}
    });
  });

  test('3. web_app_open_popup caps at 3 buttons and posts button_id or empty payload', async() => {
    const {emit, events} = setup();
    emit('web_app_open_popup', {
      title: 'Confirm Action',
      message: 'Proceed?',
      buttons: [
        {id: 'del', type: 'destructive', text: 'Delete'},
        {id: 'ok-btn', type: 'ok'},
        {id: 'cancel-btn', type: 'cancel'},
        {id: 'extra-btn', type: 'default', text: 'Ignored'}
      ]
    });
    await flushMicrotasks();

    const popup = mocks.popupInstances[0];
    expect(popup.options.buttons).toHaveLength(3);
    expect(popup.options.buttons[0].isDanger).toBe(true);
    expect(popup.options.buttons[1].langKey).toBe('OK');
    expect(popup.options.buttons[2].langKey).toBe('Cancel');

    popup.clickButton(0);
    await flushMicrotasks();
    expect(events[0]).toEqual({
      eventType: 'popup_closed',
      eventData: {button_id: 'del'}
    });

    emit('web_app_open_popup', {
      message: 'Dismiss me',
      buttons: [{id: 'close-btn', type: 'close'}]
    });
    await flushMicrotasks();
    mocks.popupInstances[1].hide();
    await flushMicrotasks();
    expect(events[1]).toEqual({
      eventType: 'popup_closed',
      eventData: {}
    });
  });

  test('4. web_app_request_fullscreen and web_app_exit_fullscreen toggle class and emit events', async() => {
    const {webApp, emit, events} = setup();
    webApp.body.requestFullscreen = vi.fn(() => Promise.resolve());

    emit('web_app_request_fullscreen');
    await flushMicrotasks();

    expect(webApp.body.classList.contains('is-fullscreen')).toBe(true);
    expect(events).toContainEqual({
      eventType: 'fullscreen_changed',
      eventData: {is_fullscreen: true}
    });

    emit('web_app_request_fullscreen');
    expect(events.at(-1)).toEqual({
      eventType: 'fullscreen_failed',
      eventData: {error: 'ALREADY_FULLSCREEN'}
    });

    emit('web_app_exit_fullscreen');
    expect(webApp.body.classList.contains('is-fullscreen')).toBe(false);
    expect(events).toContainEqual({
      eventType: 'fullscreen_changed',
      eventData: {is_fullscreen: false}
    });
  });

  test('5. web_app_request_write_access and web_app_request_phone wire to webAppPermission', async() => {
    const {emit, events, managers} = setup();

    emit('web_app_request_write_access');
    await flushMicrotasks();
    expect(mocks.permissionInstances[0].kind).toBe('write_access');
    mocks.permissionInstances[0].finish(true);
    await flushMicrotasks();

    expect(managers.appBotsManager.allowSendMessage).toHaveBeenCalledWith(777);
    expect(events[0]).toEqual({
      eventType: 'write_access_requested',
      eventData: {status: 'allowed'}
    });

    emit('web_app_request_phone');
    await flushMicrotasks();
    expect(mocks.permissionInstances[1].kind).toBe('phone');
    mocks.permissionInstances[1].finish(true);
    await flushMicrotasks();

    expect(managers.appMessagesManager.unblockBot).toHaveBeenCalledWith(777);
    expect(managers.appMessagesManager.sendContact).toHaveBeenCalledWith({
      peerId: 777,
      contactPeerId: 12345
    });
    expect(events[1]).toEqual({
      eventType: 'phone_requested',
      eventData: {status: 'sent'}
    });

    emit('web_app_request_phone');
    await flushMicrotasks();
    mocks.permissionInstances[2].finish(false);
    await flushMicrotasks();
    expect(events[2]).toEqual({
      eventType: 'phone_requested',
      eventData: {status: 'cancelled'}
    });
  });

  test('6. web_app_request_emoji_status_access and web_app_set_emoji_status wire to emoji popup', async() => {
    const {emit, events, managers} = setup();

    emit('web_app_request_emoji_status_access');
    await flushMicrotasks();
    expect(mocks.permissionInstances[0].kind).toBe('emoji');
    mocks.permissionInstances[0].finish(true);
    await flushMicrotasks();

    expect(managers.appBotsManager.toggleEmojiStatusPermission).toHaveBeenCalledWith(777, true);
    expect(events[0]).toEqual({
      eventType: 'emoji_status_access_requested',
      eventData: {status: 'allowed'}
    });

    emit('web_app_set_emoji_status', {custom_emoji_id: '555123', duration: 3600});
    await flushMicrotasks();
    expect(mocks.permissionInstances[1].kind).toBe('emoji');
    mocks.permissionInstances[1].finish(true);
    await flushMicrotasks();

    expect(managers.appUsersManager.updateEmojiStatus).toHaveBeenCalledWith(expect.objectContaining({
      _: 'emojiStatus',
      document_id: '555123'
    }));
    expect(events[1]).toEqual({
      eventType: 'emoji_status_set',
      eventData: undefined
    });

    managers.appEmojiManager.getCustomEmojiDocument.mockResolvedValueOnce(undefined);
    emit('web_app_set_emoji_status', {custom_emoji_id: 'bad-id'});
    await flushMicrotasks();
    expect(events[2]).toEqual({
      eventType: 'emoji_status_failed',
      eventData: {error: 'SUGGESTED_EMOJI_INVALID'}
    });
  });

  test('7. location check, settings, and request wire to webAppLocationAccess and geolocation', async() => {
    const getCurrentPosition = vi.fn((success) => success({
      coords: {
        latitude: 37.77,
        longitude: -122.41,
        altitude: 10,
        heading: 90,
        speed: 1.5,
        accuracy: 5,
        altitudeAccuracy: 2
      }
    }));
    const query = vi.fn(async() => ({state: 'granted'}));
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {getCurrentPosition}
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {query}
    });

    const {emit, events, managers} = setup();

    emit('web_app_check_location');
    await flushMicrotasks();
    expect(events[0]).toEqual({
      eventType: 'location_checked',
      eventData: {available: true, access_requested: false, access_granted: false}
    });

    emit('web_app_request_location');
    await flushMicrotasks();
    expect(mocks.permissionInstances[0].kind).toBe('location');
    mocks.permissionInstances[0].finish(true);
    await flushMicrotasks();

    expect(managers.appBotsManager.writeBotInternalStorage).toHaveBeenCalledWith(777, 'locationPermission', 'true');
    expect(events[1]).toEqual({
      eventType: 'location_requested',
      eventData: expect.objectContaining({
        available: true,
        latitude: 37.77,
        longitude: -122.41,
        horizontal_accuracy: 5
      })
    });

    managers.appBotsManager.readBotInternalStorage.mockResolvedValueOnce('true');
    emit('web_app_open_location_settings');
    await flushMicrotasks();
    expect(mocks.appImManager.setInnerPeer).toHaveBeenCalledWith({peerId: 777});
    expect(mocks.sidebarToggle).toHaveBeenCalledWith(true);
  });

  test('8. web_app_send_prepared_message handles sent and failed outcomes', async() => {
    const {webApp, emit, events, managers} = setup();

    emit('web_app_send_prepared_message', {id: 'prep-1'});
    await flushMicrotasks();
    expect(managers.appBotsManager.getPreparedMessage).toHaveBeenCalledWith(777, 'prep-1');
    mocks.preparedInstances[0].finish(undefined);
    await flushMicrotasks();

    expect(events[0]).toEqual({
      eventType: 'prepared_message_sent',
      eventData: undefined
    });
    expect(webApp.forceHide).toHaveBeenCalledTimes(1);

    emit('web_app_send_prepared_message', {id: 'prep-2'});
    await flushMicrotasks();
    mocks.preparedInstances[1].finish('USER_DECLINED');
    await flushMicrotasks();

    expect(events[1]).toEqual({
      eventType: 'prepared_message_failed',
      eventData: {error: 'USER_DECLINED'}
    });
  });

  test('9. web_app_download_file confirms with user, triggers download, and posts status', async() => {
    const {emit, events, managers} = setup();

    emit('web_app_download_file', {
      url: 'https://example.com/report.pdf',
      file_name: 'report.pdf'
    });
    await flushMicrotasks();

    expect(managers.appBotsManager.checkBotDownloadFileParams).toHaveBeenCalledWith(
      777,
      'report.pdf',
      'https://example.com/report.pdf'
    );
    mocks.popupInstances[0].clickButton(0);
    await flushMicrotasks();

    expect(events[0]).toEqual({
      eventType: 'file_download_requested',
      eventData: {status: 'allowed'}
    });
    expect(mocks.downloadToDisc).toHaveBeenCalledWith({
      media: {
        _: 'inputWebFileLocation',
        url: 'web-app-ext:https://example.com/report.pdf',
        access_hash: ''
      },
      fileName: 'report.pdf'
    });

    emit('web_app_download_file', {
      url: 'https://example.com/other.pdf',
      file_name: 'other.pdf'
    });
    await flushMicrotasks();
    mocks.popupInstances[1].hide();
    await flushMicrotasks();

    expect(events[1]).toEqual({
      eventType: 'file_download_requested',
      eventData: {status: 'cancelled'}
    });
  });

  test('10. web_app_read_text_from_clipboard reads clipboard for attach menu bots', async() => {
    const readText = vi.fn(async() => 'copied-secret');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {readText}
    });
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {query: vi.fn(async() => ({state: 'granted'}))}
    });

    const {emit, events} = setup({
      attachMenuBot: {bot_id: 777, pFlags: {}}
    });

    emit('web_app_read_text_from_clipboard', {req_id: 'clip-1'});
    await flushMicrotasks();
    expect(events[0]).toEqual({
      eventType: 'clipboard_text_received',
      eventData: {req_id: 'clip-1', data: 'copied-secret'}
    });

    const nonAttach = setup({attachMenuBot: undefined});
    nonAttach.emit('web_app_read_text_from_clipboard', {req_id: 'clip-2'});
    await flushMicrotasks();
    expect(nonAttach.events[0]).toEqual({
      eventType: 'clipboard_text_received',
      eventData: {req_id: 'clip-2'}
    });
  });

  test('11. web_app_switch_inline_query picks peer when chat_types given and sets inline query', async() => {
    mocks.showPickUser3Popup.mockResolvedValueOnce(5555);
    const {webApp, emit, managers} = setup();

    emit('web_app_switch_inline_query', {
      query: 'cats',
      chat_types: ['users', 'groups']
    });
    await flushMicrotasks();

    expect(webApp.forceHide).toHaveBeenCalledTimes(1);
    expect(mocks.showPickUser3Popup).toHaveBeenCalledWith(['users', 'groups'], ['send_inline']);
    expect(mocks.appImManager.setInnerPeer).toHaveBeenCalledWith({peerId: 5555});
    expect(managers.appInlineBotsManager.switchInlineQuery).toHaveBeenCalledWith(5555, undefined, 777, 'cats');
  });

  test('12. web_app_data_send calls sendWebViewData and hides simple web views', () => {
    const {webApp, emit, managers} = setup();
    emit('web_app_data_send', {data: '{"ok":true}'});

    expect(webApp.forceHide).toHaveBeenCalledTimes(1);
    expect(managers.appAttachMenuBotsManager.sendWebViewData).toHaveBeenCalledWith(777, 'Send Data', '{"ok":true}');

    const nonSimple = setup({
      webViewOptions: {botId: 777, isSimpleWebView: false}
    });
    nonSimple.emit('web_app_data_send', {data: 'ignored'});
    expect(nonSimple.managers.appAttachMenuBotsManager.sendWebViewData).not.toHaveBeenCalled();
  });

  test('13. web_app_share_to_story opens story authoring for valid URL and reports unsupported for invalid media', async() => {
    const {emit, managers} = setup();

    emit('web_app_share_to_story', {
      media_url: 'https://cdn.example.com/story.png',
      text: 'Hello story'
    });
    await flushMicrotasks();
    expect(mocks.openStoryAuthoring).toHaveBeenCalledWith({
      managers,
      peerId: 12345,
      caption: 'Hello story'
    });

    emit('web_app_share_to_story', {media_url: 'javascript:alert(1)'});
    await flushMicrotasks();
    expect(mocks.toastNew).toHaveBeenCalledWith({langPackKey: 'BotStorySharingNotSupported'});
  });
});
