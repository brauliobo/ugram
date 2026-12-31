import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import multimodalController from '@/ugram/multimodal/controller';
import {setTelegramAccountsServices} from '@/ugram/multimodal/telegramAccounts';
import {initUgramDevChannel, resetDevChannelForTests} from '@/ugram/devChannel';
import {mockBackend} from '@/tests/helpers/mockBackend';

class MockBroadcastChannel {
  static instances = [];

  constructor(name) {
    this.name = name;
    this.onmessage = null;
    this.closed = false;
    MockBroadcastChannel.instances.push(this);
  }

  postMessage(data) {
    for(const peer of MockBroadcastChannel.instances) {
      if(peer !== this && !peer.closed && peer.name === this.name && typeof peer.onmessage === 'function') {
        peer.onmessage({data});
      }
    }
  }

  close() {
    this.closed = true;
    const idx = MockBroadcastChannel.instances.indexOf(this);
    if(idx !== -1) MockBroadcastChannel.instances.splice(idx, 1);
  }
}

describe('ugram dev control channel (window.__ugram)', () => {
  const originalBroadcastChannel = globalThis.BroadcastChannel;

  beforeEach(() => {
    MockBroadcastChannel.instances = [];
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel);
    delete window.electronHelpers;
    delete window.appImManager;
    delete window.appDialogsManager;
    delete window.rootScope;

    document.body.className = 'has-auth-pages';
    document.body.innerHTML = `
      <div id="auth-pages" class="whole"></div>
      <div id="page-chats" class="whole page-chats" style="display: none;"></div>
    `;
    resetDevChannelForTests();
    multimodalController.resetForTests();
    setTelegramAccountsServices(null);
  });

  afterEach(() => {
    resetDevChannelForTests();
    multimodalController.resetForTests();
    setTelegramAccountsServices(null);
    if(originalBroadcastChannel) {
      vi.stubGlobal('BroadcastChannel', originalBroadcastChannel);
    } else {
      delete globalThis.BroadcastChannel;
    }
  });

  it('reports unauthenticated state gracefully without throwing', async() => {
    const api = initUgramDevChannel();
    expect(window.__ugram).toBe(api);
    expect(api.version).toBe('1.0.0');
    expect(api.hmrRevision).toBe(1);

    const state = api.state();
    expect(state.activeMode).toBe('telegram');
    expect(state.isElectron).toBe(false);
    expect(state.auth).toEqual({isSignedIn: false, page: 'auth'});
    expect(state.activeChat).toEqual({peerId: null, threadId: null, title: ''});
    expect(state.bridgeCount).toBe(0);

    await expect(api.telegram.listDialogs()).resolves.toEqual([]);
    expect(api.telegram.getMessages()).toEqual([]);
    expect(api.telegram.setDraft('hello')).toEqual({ok: false, reason: 'No active chat input'});
    await expect(api.telegram.sendMessage(123, 'hi')).resolves.toEqual({
      ok: false,
      reason: 'appMessagesManager.sendText unavailable'
    });
  });

  it('supports RPC dispatch across mode, bridge, telegram, dom, and events', async() => {
    document.body.className = '';
    document.body.innerHTML = `
      <div id="page-chats" class="whole page-chats">
        <div id="chatlist-container">
          <a class="chatlist-chat" data-peer-id="101"><span class="peer-title">Design Team</span><span class="dialog-subtitle-badge">3</span></a>
        </div>
        <div id="column-center">
          <div class="topbar"><span class="peer-title">Design Team</span></div>
          <div class="bubbles">
            <div class="bubble" data-mid="11" data-peer-id="101"><div class="message">Hello world</div><span class="time-inner">12:00</span></div>
            <div class="bubble is-out" data-mid="12" data-peer-id="101"><div class="message">Shipped!</div><span class="time-inner">12:01</span></div>
          </div>
        </div>
        <button id="test-action-btn" type="button">Run</button>
      </div>
    `;

    const setInnerPeer = vi.fn().mockResolvedValue(undefined);
    const setInputValue = vi.fn();
    const sendText = vi.fn().mockResolvedValue(undefined);
    const clickSpy = vi.fn();
    document.getElementById('test-action-btn').addEventListener('click', clickSpy);

    window.appImManager = {
      chat: {
        peerId: 101,
        threadId: null,
        input: {
          messageInput: {textContent: 'draft text'},
          setInputValue
        }
      },
      setInnerPeer
    };
    window.rootScope = {
      managers: ((__m) => { mockBackend({messages: {...__m.appMessagesManager, ...(__m.appMessagesManager?.filterMessagesByInputFilterFromStorage ? {filterCachedMessages: __m.appMessagesManager.filterMessagesByInputFilterFromStorage} : {})}}); return __m; })({
        appMessagesManager: {sendText}
      })
    };

    const api = initUgramDevChannel();
    expect(api.state().auth).toEqual({isSignedIn: true, page: 'chats'});

    // Mode RPC
    const modes = await api.dispatch('mode.list');
    expect(modes.map((m) => m.id)).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);
    await api.dispatch('mode.switch', {mode: 'reddit'});
    expect(await api.dispatch('mode.get')).toBe('reddit');
    await api.dispatch('mode.switch', {mode: 'x'});
    expect(await api.dispatch('mode.get')).toBe('x');
    await api.dispatch('mode.openBridge');
    expect(api.state().multimodal.bridgeOpen).toBe(true);
    await api.dispatch('mode.closeBridge');
    expect(api.state().multimodal.bridgeOpen).toBe(false);

    // Bridge RPC
    const shared = await api.dispatch('bridge.share', {source: 'x', target: 'reddit', text: 'Bridge RPC'});
    expect(shared.text).toBe('Bridge RPC');
    expect(shared.target).toBe('reddit');
    const hist = await api.dispatch('bridge.history', {limit: 5});
    expect(hist.length).toBe(1);

    // Telegram RPC
    const dialogs = await api.dispatch('telegram.listDialogs', {limit: 5});
    expect(dialogs).toEqual([{peerId: 101, title: 'Design Team', unreadCount: 3}]);

    await api.dispatch('telegram.openPeer', {peerId: 202});
    expect(setInnerPeer).toHaveBeenCalledWith({peerId: 202});

    const active = await api.dispatch('telegram.getActiveChat');
    expect(active).toMatchObject({peerId: 101, title: 'Design Team', draftText: 'draft text', visibleMessageCount: 2});

    await api.dispatch('telegram.setDraft', {text: 'Updated draft', clear: false});
    expect(setInputValue).toHaveBeenCalledWith('Updated draft', false, true);

    await api.dispatch('telegram.sendMessage', {text: 'Sent via RPC'});
    expect(sendText).toHaveBeenCalledWith({peerId: 101, text: 'Sent via RPC'});

    const messages = await api.dispatch('telegram.getMessages', {limit: 10});
    expect(messages).toHaveLength(2);
    expect(messages[1]).toMatchObject({mid: 12, text: 'Shipped!', isOut: true});

    const dom = await api.dispatch('telegram.queryDom', {selector: '#test-action-btn'});
    expect(dom[0]).toMatchObject({tag: 'button', id: 'test-action-btn', text: 'Run', visible: true});

    const clicked = await api.dispatch('telegram.click', {selector: '#test-action-btn'});
    expect(clicked.clicked).toBe(true);
    expect(clickSpy).toHaveBeenCalledOnce();

    // Accounts RPC & facade
    const initialAccounts = await api.dispatch('accounts.list', {mode: 'x'});
    expect(initialAccounts.accounts).toHaveLength(1);
    const addedAcc = await api.dispatch('accounts.add', {mode: 'x', label: 'Alt X'});
    expect(addedAcc).toMatchObject({id: 'acc-2', label: 'Alt X', active: true});
    await api.dispatch('accounts.rename', {mode: 'x', accountId: 'acc-2', label: 'Work X'});
    await api.dispatch('accounts.switch', {mode: 'x', accountId: 'default'});
    expect(api.accounts.list('x').activeAccountId).toBe('default');
    const removedAcc = await api.dispatch('accounts.remove', {mode: 'x', accountId: 'acc-2'});
    expect(removedAcc).toEqual({removedAccountId: 'acc-2'});

    await expect(api.dispatch('does.not.exist')).rejects.toThrow('Unknown dev channel method');
  });

  it('handles BroadcastChannel requests and responds with structured RPC payloads', async() => {
    initUgramDevChannel();

    const remote = new BroadcastChannel('ugram-dev-channel');
    const responses = [];
    remote.onmessage = (event) => responses.push(event.data);

    remote.postMessage({
      type: 'ugram:control:request',
      id: 'req-1',
      method: 'ping'
    });
    remote.postMessage({
      type: 'ugram:control:request',
      id: 'req-2',
      method: 'unknown.method'
    });

    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(responses).toContainEqual({
      type: 'ugram:control:response',
      id: 'req-1',
      ok: true,
      result: {pong: true, version: '1.0.0', hmrRevision: 1}
    });
    expect(responses).toContainEqual({
      type: 'ugram:control:response',
      id: 'req-2',
      ok: false,
      error: 'Unknown dev channel method: unknown.method'
    });

    remote.close();
  });

  it('preserves state, events, listeners, and facade identity across HMR reloads', async() => {
    const facadeBefore = initUgramDevChannel();
    const received = [];
    const unsub = facadeBefore.events.subscribe((evt) => received.push(evt));

    facadeBefore.events.emit('custom:before', {step: 1});
    expect(facadeBefore.hmrRevision).toBe(1);

    const hotMod = await import('@/ugram/devChannel?hmr=1');
    const facadeAfter = hotMod.initUgramDevChannel();

    expect(facadeAfter).toBe(facadeBefore);
    expect(facadeAfter.hmrRevision).toBe(2);
    expect(facadeAfter.events.recent(20).some((e) => e.type === 'custom:before')).toBe(true);

    facadeAfter.events.emit('custom:after', {step: 2});
    expect(received.some((e) => e.type === 'custom:after')).toBe(true);

    unsub();
  });

  it('supports window.__ugram.accounts RPC for Telegram multi-account alongside external modes', async() => {
    const changeAccountSpy = vi.fn();
    setTelegramAccountsServices({
      getAccountController: async() => ({
        get: vi.fn(async(n) => (n === 1 ? {userId: 111} : (n === 2 ? {userId: 222} : {})))
      }),
      getCurrentAccount: async() => 1,
      changeAccount: changeAccountSpy,
      getConstants: async() => ({MAX_ACCOUNTS_FREE: 3, MAX_ACCOUNTS_PREMIUM: 4, MAX_ACCOUNTS: 4}),
      getRootScope: async() => ({
        managers: ((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
          appUsersManager: {
            getSelf: vi.fn(async() => ({id: 111, first_name: 'Main', username: 'mainuser'})),
            getUser: vi.fn(async(uid) => (uid === 222 ? {id: 222, first_name: 'Alt'} : null))
          }
        })
      }),
      getApiManagerProxy: async() => ({
        hasSomeonePremium: vi.fn(async() => false),
        getUser: vi.fn(() => null)
      }),
      getCreateProxiedManagersForAccount: async() => () => (((__m) => { mockBackend({users: {...__m.appUsersManager, ...(__m.appUsersManager?.getApiUsers ? {fetchUsers: __m.appUsersManager.getApiUsers} : {}), ...(__m.appUsersManager?.getUserInput ? {resolveUserRef: __m.appUsersManager.getUserInput} : {})}}); return __m; })({
        appUsersManager: {
          getSelf: vi.fn(async() => ({id: 222, first_name: 'Alt'}))
        }
      })),
      getUiNotificationsManager: async() => ({
        getNotificationsCountForAllAccounts: vi.fn(async() => ({1: 0, 2: 4}))
      })
    });

    const api = initUgramDevChannel();
    const tgAccounts = await api.dispatch('accounts.list', {mode: 'telegram'});
    expect(tgAccounts.mode).toBe('telegram');
    expect(tgAccounts.activeAccountId).toBe('1');
    expect(tgAccounts.canAddAccount).toBe(true);
    expect(tgAccounts.accounts).toHaveLength(2);
    expect(tgAccounts.accounts[0]).toMatchObject({id: '1', label: 'Main', subtitle: '@mainuser', active: true, renamable: false, removable: false});
    expect(tgAccounts.accounts[1]).toMatchObject({id: '2', label: 'Alt', unreadCount: 4, active: false});

    // Listing all modes includes telegram alongside x, whatsapp, reddit
    const allAccounts = api.accounts.list();
    expect(Object.keys(allAccounts)).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);

    // Switch & add delegate to Telegram changeAccount
    await api.dispatch('accounts.switch', {mode: 'telegram', accountId: '2'});
    expect(changeAccountSpy).toHaveBeenCalledWith(2, false, false);

    changeAccountSpy.mockClear();
    const added = await api.dispatch('accounts.add', {mode: 'telegram'});
    expect(added.accountNumber).toBe(3);
    expect(changeAccountSpy).toHaveBeenCalledWith(3, false, false);

    // Rename & remove reject cleanly for Telegram
    await expect(api.dispatch('accounts.rename', {mode: 'telegram', accountId: '1', label: 'X'})).rejects.toThrow('Telegram accounts cannot be renamed');
    await expect(api.dispatch('accounts.remove', {mode: 'telegram', accountId: '2'})).rejects.toThrow('Telegram accounts cannot be removed');
  });
});
