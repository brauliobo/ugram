import {expect, test} from '../telegram';

const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=';

test('reports unauthenticated state gracefully over window.__ugram', async({page, boot}) => {
  await boot([]);
  await expect(page.locator('#auth-flow-root')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.__ugram))).toBe(true);

  const snapshot = await page.evaluate(async() => {
    const api = window.__ugram;
    const state = api.state();
    const dialogs = await api.telegram.listDialogs();
    const messages = api.telegram.getMessages();
    const draft = api.telegram.setDraft('hello');
    return {
      version: api.version,
      activeMode: state.activeMode,
      isElectron: state.isElectron,
      auth: state.auth,
      activeChat: state.activeChat,
      bridgeCount: state.bridgeCount,
      dialogs,
      messages,
      draft
    };
  });

  expect(snapshot).toEqual({
    version: '1.0.0',
    activeMode: 'telegram',
    isElectron: false,
    auth: {isSignedIn: false, page: 'auth'},
    activeChat: {peerId: null, threadId: null, title: ''},
    bridgeCount: 0,
    dialogs: [],
    messages: [],
    draft: {ok: false, reason: 'No active chat input'}
  });
});

test('switches Ugram workspace modes, reorders tabs, bridges payloads and drives the app via __ugram RPC', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', username: 'alicedev', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', username: 'bobdev', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', username: 'caroldev', phone: '15550100003'});

  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Design review ready'});
  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'QA ping'});

  await page.setViewportSize({width: 1280, height: 800});
  await boot([alice]);

  await expect(page.locator('#ugram-multimodal-bar')).toBeVisible();
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Carol'})).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(window.__ugram))).toBe(true);

  // Switch modes via tabs and keyboard shortcuts (Ctrl+2..4, Ctrl+1)
  await page.locator('[data-ugram-mode="x"]').click();
  await expect(page.locator('html')).toHaveClass(/ugram-mode-external-active/);
  await expect(page.locator('#page-chats')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#ugram-service-viewport')).toBeVisible();
  await expect(page.locator('#ugram-service-viewport')).toContainText('X Companion Workspace');

  await page.keyboard.press('Control+3');
  await expect(page.locator('#ugram-service-viewport')).toContainText('WhatsApp Companion Workspace');

  await page.keyboard.press('Control+4');
  await expect(page.locator('#ugram-service-viewport')).toContainText('Reddit Companion Workspace');

  await page.keyboard.press('Control+1');
  await expect(page.locator('#ugram-service-viewport')).toBeHidden();
  await expect(page.locator('#page-chats')).not.toHaveAttribute('aria-hidden', 'true');

  // Reorder workspace tabs by pointer drag-and-drop and verify persisted order after reload
  const initialOrder = await page.evaluate(() =>
    [...document.querySelectorAll('#ugram-multimodal-bar .ugram-multimodal-tab')].map((el) => el.dataset.ugramMode)
  );
  expect(initialOrder).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);

  const xTabBox = await page.locator('[data-ugram-mode="x"]').boundingBox();
  const redditTabBox = await page.locator('[data-ugram-mode="reddit"]').boundingBox();
  await page.mouse.move(xTabBox.x + xTabBox.width / 2, xTabBox.y + xTabBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(redditTabBox.x + redditTabBox.width / 2 + 12, redditTabBox.y + redditTabBox.height / 2, {steps: 10});
  await page.mouse.up();

  await expect.poll(() => page.evaluate(() =>
    [...document.querySelectorAll('#ugram-multimodal-bar .ugram-multimodal-tab')].map((el) => el.dataset.ugramMode)
  )).toEqual(['telegram', 'whatsapp', 'reddit', 'x']);

  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.locator('#ugram-cold-shell')).toHaveCount(0);
  await expect(page.locator('#ugram-multimodal-bar')).toBeVisible();
  await expect(page.locator('#chatlist-container .chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    [...document.querySelectorAll('#ugram-multimodal-bar .ugram-multimodal-tab')].map((el) => el.dataset.ugramMode)
  )).toEqual(['telegram', 'whatsapp', 'reddit', 'x']);
  await expect.poll(() => page.evaluate(() => Boolean(window.__ugram))).toBe(true);

  // Open Bob's chat via window.__ugram RPC and drive draft/send/DOM queries
  const dialogs = await page.evaluate(() => window.__ugram.dispatch('telegram.listDialogs', {limit: 10}));
  expect(dialogs.some((d) => d.title.includes('Bob'))).toBe(true);
  expect(telegram.requestsOf('messages.getDialogs').length).toBeGreaterThan(0);

  const openRes = await page.evaluate((peerId) => window.__ugram.dispatch('telegram.openPeer', {peerId}), bob.id);
  expect(openRes).toEqual({ok: true, peerId: bob.id});
  await expect(page.locator('.chat.active .chat-info .peer-title')).toContainText('Bob');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Design review ready'})).toBeVisible();

  await page.evaluate(() => window.__ugram.dispatch('telegram.setDraft', {text: 'RPC draft text', clear: true}));
  await expect(page.locator('.chat.active .input-message-input[data-peer-id]')).toContainText('RPC draft text');

  const sendReqPromise = telegram.request('messages.sendMessage');
  await page.evaluate((peerId) => window.__ugram.dispatch('telegram.sendMessage', {peerId, text: 'Sent via __ugram RPC'}), bob.id);
  const sentReq = await sendReqPromise;
  expect(sentReq.params.message).toBe('Sent via __ugram RPC');
  await expect(page.locator('.chat.active .bubble.is-out .translatable-message', {hasText: 'Sent via __ugram RPC'})).toBeVisible();

  const chatSnap = await page.evaluate(async() => {
    const active = await window.__ugram.dispatch('telegram.getActiveChat');
    const msgs = await window.__ugram.dispatch('telegram.getMessages', {limit: 10});
    const dom = await window.__ugram.dispatch('telegram.queryDom', {selector: '#ugram-bridge-toggle-btn'});
    const modes = await window.__ugram.dispatch('mode.list');
    await window.__ugram.dispatch('mode.switch', {mode: 'reddit'});
    const afterSwitch = await window.__ugram.dispatch('mode.get');
    await window.__ugram.dispatch('mode.switch', {mode: 'telegram'});
    return {active, msgs, dom, modes: modes.map((m) => m.id), afterSwitch};
  });
  expect(chatSnap.active.title).toContain('Bob');
  expect(chatSnap.msgs.some((m) => m.text === 'Sent via __ugram RPC' && m.isOut)).toBe(true);
  expect(chatSnap.dom[0]).toMatchObject({tag: 'button', id: 'ugram-bridge-toggle-btn', visible: true});
  expect(chatSnap.modes).toEqual(['telegram', 'x', 'whatsapp', 'reddit']);
  expect(chatSnap.afterSwitch).toBe('reddit');

  // Bridge drawer UI: share payload via bridge, inspect feed card, deliver into active chat & media picker
  await page.evaluate(async() => {
    await window.__ugram.dispatch('bridge.share', {
      source: 'x',
      target: 'reddit',
      text: 'Cross-mode release note',
      url: 'https://example.com/release'
    });
  });
  await page.keyboard.press('Control+Shift+B');
  const drawer = page.locator('#ugram-bridge-drawer');
  await expect(drawer).toBeVisible();
  await drawer.locator('[data-drawer-tab="bridge"]').click();

  const cards = drawer.locator('.ugram-bridge-card');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Cross-mode release note');
  await cards.first().locator('[data-bridge-deliver="telegram-active"]').click();
  await expect(drawer).toBeHidden();
  await expect(page.locator('.chat.active .input-message-input[data-peer-id]')).toContainText('Cross-mode release note');
  await expect(page.locator('.chat.active .input-message-input[data-peer-id]')).toContainText('https://example.com/release');

  const preview = await telegram.request('messages.getWebPage', ({url}) => url === 'https://example.com/release');
  expect(preview.error.type).toBe('WEBPAGE_NOT_FOUND');

  // Quick Share composer in drawer sends to Telegram and opens recipient picker
  await page.keyboard.press('Control+Shift+B');
  await expect(drawer).toBeVisible();
  await drawer.locator('[data-bridge-field="text"]').fill('Quick drawer compose');
  await drawer.locator('[data-bridge-send="telegram"]').click();
  const quickPicker = page.locator('.popup-forward');
  await expect(quickPicker).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(quickPicker).toHaveCount(0);

  // Bridge image share delivers through recipient picker -> PopupNewMedia
  await page.evaluate(async(dataUrl) => {
    await window.__ugram.dispatch('bridge.share', {
      source: 'x',
      target: 'reddit',
      text: 'Shared screenshot caption',
      files: [{name: 'pixel.png', mime: 'image/png', dataUrl}]
    });
    await window.__ugram.dispatch('mode.openBridge');
  }, ONE_PIXEL_PNG_DATA_URL);
  await expect(drawer).toBeVisible();
  const sharedCard = drawer.locator('.ugram-bridge-card', {hasText: 'Shared screenshot caption'});
  await expect(sharedCard).toBeVisible();
  await sharedCard.locator('[data-bridge-deliver="telegram"]').click();

  const picker = page.locator('.popup-forward');
  await expect(picker).toBeVisible();
  await picker.locator(`.selector.active .row[data-peer-id="${carol.id}"]`).click();
  await expect(page.locator('.popup-new-media')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.popup-new-media')).toHaveCount(0);

  // Account RPC across Telegram and external companion modes
  const accountSnap = await page.evaluate(async() => {
    const api = window.__ugram;
    const tg = await api.dispatch('accounts.list', {mode: 'telegram'});
    const xInitial = await api.dispatch('accounts.list', {mode: 'x'});
    const xAdded = await api.dispatch('accounts.add', {mode: 'x', label: 'Alt X'});
    await api.dispatch('accounts.rename', {mode: 'x', accountId: xAdded.id, label: 'Work X'});
    await api.dispatch('accounts.switch', {mode: 'x', accountId: 'default'});
    const afterSwitch = api.accounts.list('x').activeAccountId;
    const removed = await api.dispatch('accounts.remove', {mode: 'x', accountId: xAdded.id});
    let tgRenameError = '';
    try {
      await api.dispatch('accounts.rename', {mode: 'telegram', accountId: '1', label: 'X'});
    } catch(err) {
      tgRenameError = err.message;
    }
    let tgRemoveError = '';
    try {
      await api.dispatch('accounts.remove', {mode: 'telegram', accountId: '1'});
    } catch(err) {
      tgRemoveError = err.message;
    }
    return {tg, xInitialCount: xInitial.accounts.length, xAdded, afterSwitch, removed, tgRenameError, tgRemoveError};
  });
  expect(accountSnap.tg.activeAccountId).toBe('1');
  expect(accountSnap.tg.accounts[0].label).toContain('Alice');
  expect(accountSnap.xInitialCount).toBe(1);
  expect(accountSnap.xAdded).toMatchObject({id: 'acc-2', label: 'Alt X'});
  expect(accountSnap.afterSwitch).toBe('default');
  expect(accountSnap.removed).toEqual({removedAccountId: 'acc-2'});
  expect(accountSnap.tgRenameError).toContain('Telegram accounts cannot be renamed');
  expect(accountSnap.tgRemoveError).toContain('Telegram accounts cannot be removed');

  // BroadcastChannel and window.postMessage RPC dispatch + events bus
  const rpcResults = await page.evaluate(async() => {
    const api = window.__ugram;
    const received = [];
    const unsub = api.events.subscribe((evt) => received.push(evt));
    api.events.emit('s07:probe', {ok: true});

    const bc = new BroadcastChannel('ugram-dev-channel');
    const bcReplies = [];
    const bcDone = new Promise((resolve) => {
      bc.onmessage = (e) => {
        bcReplies.push(e.data);
        if(bcReplies.length >= 2) resolve();
      };
    });
    bc.postMessage({type: 'ugram:control:request', id: 'bc-1', method: 'ping'});
    bc.postMessage({type: 'ugram:control:request', id: 'bc-2', method: 'does.not.exist'});
    await bcDone;
    bc.close();

    const pmReply = await new Promise((resolve) => {
      const onMsg = (e) => {
        if(e.data?.type === 'ugram:control:response' && e.data?.id === 'pm-1') {
          window.removeEventListener('message', onMsg);
          resolve(e.data);
        }
      };
      window.addEventListener('message', onMsg);
      window.postMessage({type: 'ugram:control:request', id: 'pm-1', method: 'state'}, '*');
    });

    unsub();
    return {
      bcReplies,
      pmReply,
      recentHasProbe: api.events.recent(20).some((e) => e.type === 's07:probe'),
      receivedHasProbe: received.some((e) => e.type === 's07:probe')
    };
  });
  expect(rpcResults.bcReplies).toContainEqual({
    type: 'ugram:control:response',
    id: 'bc-1',
    ok: true,
    result: {pong: true, version: '1.0.0', hmrRevision: 1}
  });
  expect(rpcResults.bcReplies).toContainEqual({
    type: 'ugram:control:response',
    id: 'bc-2',
    ok: false,
    error: 'Unknown dev channel method: does.not.exist'
  });
  expect(rpcResults.pmReply.ok).toBe(true);
  expect(rpcResults.pmReply.result.auth).toEqual({isSignedIn: true, page: 'chats'});
  expect(rpcResults.recentHasProbe).toBe(true);
  expect(rpcResults.receivedHasProbe).toBe(true);

  // Ugram UX preset/density/motion and streamer mode via control-plane API and Privacy UI
  const e2eCheck = await page.evaluate(() => {
    const api = window.__ugramE2E;
    api.applyUgramUx({
      appearance: {streamerMode: true},
      ux: {preset: 'tdesktop', density: 'compact', motion: 'reduced'}
    });
    const root = document.documentElement;
    return {
      streamer: root.classList.contains('ugram-ux-streamer'),
      preset: root.dataset.ugramUxPreset,
      density: root.dataset.ugramUxDensity,
      motion: root.dataset.ugramUxMotion,
      hide: api.matchesShadowHide([{id: '1', pattern: 'secret', enabled: true}], 'top secret'),
      flags: api.getForwardFlags('hideSender'),
      expired: api.isRecordExpired(0, 1)
    };
  });
  expect(e2eCheck).toEqual({
    streamer: true,
    preset: 'tdesktop',
    density: 'compact',
    motion: 'reduced',
    hide: true,
    flags: {dropAuthor: true, dropCaptions: false},
    expired: true
  });
});
