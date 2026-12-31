import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {
  AUTOMATION_STARTER_TEMPLATES,
  createRuleFromTemplate,
  validateAutomationRule
} from '@/ugram/multimodal/automationTemplates';
import multimodalController from '@/ugram/multimodal/controller';
import {
  destroyTelegramAutomationRuntime,
  executeTelegramForward,
  executeTelegramSend,
  extractIncomingTelegramMessage,
  initTelegramAutomationRuntime,
  listCachedTelegramPeers,
  openTelegramChat,
  setTelegramAutomationServices
} from '@/ugram/multimodal/telegramAutomationRuntime';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('Telegram Automation Runtime, Templates & Controller Drawer Inset', () => {
  beforeEach(() => {
    delete window.electronHelpers;
    localStorage.clear();
    destroyTelegramAutomationRuntime();
    setTelegramAutomationServices(null);
    multimodalController.resetForTests();
  });

  afterEach(() => {
    destroyTelegramAutomationRuntime();
    setTelegramAutomationServices(null);
    multimodalController.resetForTests();
    delete window.electronHelpers;
  });

  it('provides 5 built-in starter templates and validates rule configurations', () => {
    expect(AUTOMATION_STARTER_TEMPLATES.map((t) => t.id)).toEqual([
      'x-likes-bot-forward',
      'x-bookmarks-telegram',
      'reddit-saves-telegram',
      'telegram-channel-relay',
      'clipboard-link-bot'
    ]);

    const xLikesRule = createRuleFromTemplate('x-likes-bot-forward');
    expect(xLikesRule.trigger.type).toBe('x.like');
    expect(xLikesRule.actions[0].type).toBe('telegram.waitReplyAndForward');
    expect(xLikesRule.actions[0].mediaOnly).toBe(true);

    // Fails validation until botPeerId & targetPeerIds are picked
    const invalid = validateAutomationRule(xLikesRule);
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.length).toBeGreaterThanOrEqual(2);

    xLikesRule.actions[0].botPeerId = 777;
    xLikesRule.actions[0].targetPeerIds = [-1001];
    expect(validateAutomationRule(xLikesRule)).toEqual({valid: true, errors: []});
  });

  it('lists cached Telegram peers without network RPCs, executes send/forward, and watches incoming messages only when needed', async() => {
    const rootListeners = new Map();
    const emitRoot = (event, payload) => {
      for(const fn of rootListeners.get(event) || []) {
        fn(payload);
      }
    };

    const sendText = vi.fn(async({peerId, text}) => {
      emitRoot('message_sent', {
        mid: 901,
        message: {peerId, mid: 901, message: text}
      });
    });
    const forwardMessages = vi.fn(async() => undefined);

    const peersById = new Map([
      [777, {_: 'user', id: 777, first_name: 'Media', last_name: 'Bot', username: 'mediabot', pFlags: {bot: true}}],
      [-1001, {_: 'channel', id: 1001, title: 'My Clips', username: 'myclips', pFlags: {broadcast: true}}],
      [-2002, {_: 'chat', id: 2002, title: 'Friends Group', pFlags: {}}],
      [42, {_: 'user', id: 42, first_name: 'Alice', pFlags: {}}]
    ]);

    const mockRootScope = {
      myId: 100,
      addEventListener: vi.fn((name, fn) => {
        if(!rootListeners.has(name)) rootListeners.set(name, new Set());
        rootListeners.get(name).add(fn);
      }),
      removeEventListener: vi.fn((name, fn) => {
        rootListeners.get(name)?.delete(fn);
      }),
      managers: ((__m) => { mockBackend({dialogs: {...__m.dialogsStorage}, messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        dialogsStorage: {
          getCachedDialogs: vi.fn(async() => [
            {peerId: 777},
            {peerId: -1001},
            {peerId: -2002},
            {peerId: 42}
          ])
        },
        appMessagesManager: {
          sendText,
          forwardMessages
        }
      })
    };

    const mockApiManagerProxy = {
      getPeer: vi.fn((peerId) => peersById.get(peerId) || null)
    };

    let telegramReqCb = null;
    let stateChangeCb = null;
    const reportedIncoming = [];
    const sentResponses = [];

    const mockAutomationApi = {
      getState: vi.fn(async() => ({hasTelegramWatchers: false})),
      onStateChange: vi.fn((cb) => {
        stateChangeCb = cb;
        return vi.fn();
      }),
      onTelegramRequest: vi.fn((cb) => {
        telegramReqCb = cb;
        return vi.fn();
      }),
      sendTelegramResponse: vi.fn((payload) => sentResponses.push(payload)),
      reportTelegramIncoming: vi.fn((msg) => reportedIncoming.push(msg))
    };

    setTelegramAutomationServices({
      getRootScope: async() => mockRootScope,
      getApiManagerProxy: async() => mockApiManagerProxy,
      getAutomationApi: () => mockAutomationApi
    });

    // 1. Direct peer list
    const peers = await listCachedTelegramPeers();
    expect(peers).toEqual([
      {peerId: 100, title: 'Saved Messages', kind: 'saved', username: '', canSend: true},
      {peerId: 777, title: 'Media Bot', kind: 'bot', username: 'mediabot', canSend: true},
      {peerId: -1001, title: 'My Clips', kind: 'channel', username: 'myclips', canSend: false},
      {peerId: -2002, title: 'Friends Group', kind: 'group', username: '', canSend: true},
      {peerId: 42, title: 'Alice', kind: 'user', username: '', canSend: true}
    ]);

    // 2. Direct send captures sentMid via message_sent
    const sendRes = await executeTelegramSend({peerId: 777, text: 'https://x.com/a/status/1'});
    expect(sendRes).toEqual({sent: true, peerId: 777, sentMid: 901});
    expect(sendText).toHaveBeenCalledWith({peerId: 777, text: 'https://x.com/a/status/1'});

    // 3. Direct forward sends sorted deduped mids to each target with dropAuthor
    await executeTelegramForward({
      fromPeerId: 777,
      targetPeerIds: [-1001, -2002],
      mids: [905, 903, 905, 904],
      dropAuthor: true
    });
    expect(forwardMessages).toHaveBeenNthCalledWith(1, {
      peerId: -1001,
      fromPeerId: 777,
      mids: [903, 904, 905],
      dropAuthor: true
    });
    expect(forwardMessages).toHaveBeenNthCalledWith(2, {
      peerId: -2002,
      fromPeerId: 777,
      mids: [903, 904, 905],
      dropAuthor: true
    });

    // 4. Message extraction classifies media & skips outgoing/service messages
    expect(extractIncomingTelegramMessage({_: 'messageService', peerId: 777, mid: 1})).toBeNull();
    expect(extractIncomingTelegramMessage({_: 'message', peerId: 777, mid: 2, pFlags: {out: true}})).toBeNull();
    expect(extractIncomingTelegramMessage({
      _: 'message',
      peerId: 777,
      mid: 902,
      grouped_id: '777001',
      reply_to: {reply_to_msg_id: 901},
      media: {_: 'messageMediaDocument', document: {type: 'video', mime_type: 'video/mp4'}}
    }, mockApiManagerProxy)).toMatchObject({
      peerId: 777,
      mid: 902,
      groupedId: '777001',
      replyToMsgId: 901,
      hasMedia: true,
      mediaType: 'video',
      peerTitle: 'Media Bot'
    });

    // 5. Full runtime init: skips incoming reports while hasTelegramWatchers=false
    await initTelegramAutomationRuntime();
    emitRoot('history_append', {
      message: {
        _: 'message',
        peerId: 777,
        mid: 902,
        media: {_: 'messageMediaPhoto', photo: {id: 1}}
      }
    });
    expect(reportedIncoming).toHaveLength(0);

    // Enable watchers -> incoming message is reported once even if both history_append & history_multiappend fire
    stateChangeCb({hasTelegramWatchers: true});
    const incomingMsg = {
      _: 'message',
      peerId: 777,
      mid: 903,
      media: {_: 'messageMediaPhoto', photo: {id: 2}}
    };
    emitRoot('history_append', {message: incomingMsg});
    emitRoot('history_multiappend', incomingMsg);
    expect(reportedIncoming).toHaveLength(1);
    expect(reportedIncoming[0]).toMatchObject({peerId: 777, mid: 903, mediaType: 'photo'});

    // IPC request round-trip for listPeers
    await telegramReqCb({requestId: 'req-peers', action: 'listPeers', payload: {}});
    expect(sentResponses[0]).toMatchObject({
      requestId: 'req-peers',
      ok: true,
      result: {peers: expect.arrayContaining([expect.objectContaining({peerId: 777, kind: 'bot'})])}
    });
  });

  it('uses drawer right-inset without hiding the active page when Electron preload supports setDrawerInset, and supports localStorage automation CRUD', async() => {
    const mmApi = {
      getState: vi.fn().mockResolvedValue({activeMode: 'reddit', overlayVisible: false, isolatedShell: true}),
      switchMode: vi.fn(async(mode) => ({activeMode: mode})),
      setBounds: vi.fn(),
      setOverlayVisible: vi.fn(),
      setDrawerInset: vi.fn(),
      onStateChange: vi.fn(() => vi.fn())
    };
    window.electronHelpers = {multimodal: mmApi};

    await multimodalController.init({shellHost: true});
    await multimodalController.switchMode('reddit');
    mmApi.setOverlayVisible.mockClear();

    // Opening Bridge drawer sets rightInset=400 and keeps open=false (active page stays mounted & interactive!)
    multimodalController.openBridge();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith({open: false, rightInset: 400});
    expect(multimodalController.getState().overlayVisible).toBe(false);
    expect(multimodalController.getState().drawerRightInset).toBe(400);

    // Resizing drawer updates rightInset while keeping view mounted
    multimodalController.setDrawerWidth(460);
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith({open: false, rightInset: 460});

    // Opening AccountMenu while Bridge is open sets open=true while preserving rightInset
    multimodalController.openAccountMenu();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith({open: true, rightInset: 460});
    multimodalController.closeAccountMenu();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith({open: false, rightInset: 460});

    // Closing Bridge resets rightInset to 0
    multimodalController.closeBridge();
    expect(mmApi.setOverlayVisible).toHaveBeenLastCalledWith({open: false, rightInset: 0});

    // LocalStorage fallback automation CRUD when Electron automation IPC is not present
    const tplRule = multimodalController.createAutomationRuleFromTemplate('x-bookmarks-telegram', {
      actions: [{type: 'telegram.send', peerId: 100, peerTitle: 'Saved Messages', template: '{{url}}'}]
    });
    const saved = await multimodalController.saveAutomationRule(tplRule);
    expect(multimodalController.getState().automationState.rules).toHaveLength(1);
    await multimodalController.toggleAutomationRule(saved.rule.id, false);
    expect(multimodalController.getState().automationState.rules[0].enabled).toBe(false);
    await multimodalController.setAutomationMasterEnabled(false);
    expect(multimodalController.getState().automationState.masterEnabled).toBe(false);
    await multimodalController.testAutomationRule(saved.rule.id);
    expect(multimodalController.getState().automationState.runs).toHaveLength(1);
    await multimodalController.clearAutomationRuns();
    expect(multimodalController.getState().automationState.runs).toHaveLength(0);
    await multimodalController.deleteAutomationRule(saved.rule.id);
    expect(multimodalController.getState().automationState.rules).toHaveLength(0);
  });

  it('forwards per destination independently on partial failure, reports message_edit live progress, and opens chats via appImManager.setInnerPeer', async() => {
    const rootListeners = new Map();
    const emitRoot = (event, payload) => {
      for(const fn of rootListeners.get(event) || []) {
        fn(payload);
      }
    };

    const forwardMessages = vi.fn(async({peerId}) => {
      if(peerId === -1001) {
        const err = new Error('CHAT_ADMIN_REQUIRED');
        err.code = 400;
        err.type = 'CHAT_ADMIN_REQUIRED';
        throw err;
      }
    });
    const setInnerPeer = vi.fn(async() => undefined);

    const mockRootScope = {
      myId: 100,
      addEventListener: vi.fn((name, fn) => {
        if(!rootListeners.has(name)) rootListeners.set(name, new Set());
        rootListeners.get(name).add(fn);
      }),
      removeEventListener: vi.fn((name, fn) => {
        rootListeners.get(name)?.delete(fn);
      }),
      managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        appMessagesManager: {
          forwardMessages
        }
      })
    };

    const reportedIncoming = [];
    const sentResponses = [];
    let telegramReqCb = null;
    let stateChangeCb = null;

    const mockAutomationApi = {
      getState: vi.fn(async() => ({hasTelegramWatchers: true})),
      onStateChange: vi.fn((cb) => {
        stateChangeCb = cb;
        return vi.fn();
      }),
      onTelegramRequest: vi.fn((cb) => {
        telegramReqCb = cb;
        return vi.fn();
      }),
      sendTelegramResponse: vi.fn((payload) => sentResponses.push(payload)),
      reportTelegramIncoming: vi.fn((msg) => reportedIncoming.push(msg))
    };

    setTelegramAutomationServices({
      getRootScope: async() => mockRootScope,
      getApiManagerProxy: async() => ({getPeer: () => null}),
      getAppImManager: async() => ({setInnerPeer}),
      getAutomationApi: () => mockAutomationApi
    });

    // 1. Per-destination resilient forward: -1001 fails, -1002 STILL succeeds!
    const fwdRes = await executeTelegramForward({
      fromPeerId: 777,
      targetPeerIds: [-1001, -1002],
      mids: [502],
      dropAuthor: true
    });
    expect(forwardMessages).toHaveBeenCalledTimes(2);
    expect(fwdRes).toMatchObject({
      forwarded: true,
      forwardedCount: 1,
      failedCount: 1,
      results: [
        {peerId: -1001, ok: false, error: 'CODE#400 CHAT_ADMIN_REQUIRED'},
        {peerId: -1002, ok: true}
      ]
    });

    // 2. Direct openTelegramChat invokes appImManager.setInnerPeer with peerId + lastMsgId
    await openTelegramChat({peerId: 777, msgId: 190172});
    expect(setInnerPeer).toHaveBeenCalledWith({peerId: 777, lastMsgId: 190172});

    // 3. Runtime listens to message_edit and forwards live progress edits even for the same mid
    await initTelegramAutomationRuntime();
    stateChangeCb({hasTelegramWatchers: true});

    emitRoot('history_append', {
      message: {
        _: 'message',
        peerId: 777,
        mid: 190173,
        message: 'Downloading metadata...'
      }
    });
    emitRoot('message_edit', {
      peerId: 777,
      mid: 190173,
      message: {
        _: 'message',
        peerId: 777,
        mid: 190173,
        message: 'Uploading 65%...'
      }
    });

    expect(reportedIncoming).toHaveLength(2);
    expect(reportedIncoming[0]).toMatchObject({
      peerId: 777,
      mid: 190173,
      text: 'Downloading metadata...',
      isEdit: false
    });
    expect(reportedIncoming[1]).toMatchObject({
      peerId: 777,
      mid: 190173,
      text: 'Uploading 65%...',
      isEdit: true
    });

    // 4. IPC request round-trip for openChat
    setInnerPeer.mockClear();
    await telegramReqCb({requestId: 'req-open', action: 'openChat', payload: {peerId: -1002, msgId: 42}});
    expect(setInnerPeer).toHaveBeenCalledWith({peerId: -1002, lastMsgId: 42});
    expect(sentResponses.at(-1)).toMatchObject({
      requestId: 'req-open',
      ok: true,
      result: {opened: true, peerId: -1002, msgId: 42}
    });
  });
});
