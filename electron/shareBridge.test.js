// @vitest-environment node

import {describe, expect, it, vi} from 'vitest';

const {
  BRIDGE_CHANNELS,
  createShareBridge,
  MAX_HISTORY_ITEMS,
  MAX_IMAGE_BYTES,
  normalizeShareInput
} = require('./shareBridge');

function createHarness(overrides = {}) {
  const sentToMain = [];
  const mainWindow = {
    isDestroyed: vi.fn(() => false),
    webContents: {
      send: vi.fn((channel, payload) => sentToMain.push([channel, payload]))
    }
  };

  const multimodal = {
    switchMode:         vi.fn(async() => ({})),
    switchAccount:      vi.fn(async() => ({})),
    deliverShareToView: vi.fn(async() => ({delivered: true, method: 'composer', reason: null}))
  };

  const ipcHandlers = new Map();
  const ipcMain = {
    handle:        vi.fn((channel, fn) => ipcHandlers.set(channel, fn)),
    removeHandler: vi.fn((channel) => ipcHandlers.delete(channel))
  };

  const clipboard = {
    writeText:  vi.fn(),
    writeImage: vi.fn()
  };

  const nativeImage = {
    createFromDataURL: vi.fn(() => ({isEmpty: () => false}))
  };

  const fetchImpl = vi.fn(async() => ({
    ok:          true,
    headers:     new Headers({'content-type': 'image/png', 'content-length': '4'}),
    arrayBuffer: async() => Uint8Array.from([137, 80, 78, 71]).buffer
  }));

  const bridge = createShareBridge({
    mainWindow,
    multimodal,
    ipcMain,
    clipboard,
    nativeImage,
    fetchImpl,
    ...overrides
  });

  return {bridge, clipboard, fetchImpl, ipcHandlers, ipcMain, mainWindow, multimodal, nativeImage, sentToMain};
}

describe('Electron main-process sharing bridge', () => {
  it('normalizes share payloads and infers kind', () => {
    const textItem = normalizeShareInput({source: 'x', target: 'telegram', text: '  hello world  '});
    expect(textItem).toMatchObject({
      source: 'x',
      target: 'telegram',
      kind:   'text',
      text:   'hello world',
      url:    '',
      files:  [],
      status: 'queued'
    });
    expect(typeof textItem.id).toBe('string');

    const linkItem = normalizeShareInput({source: 'whatsapp', target: 'x', url: 'https://example.com'});
    expect(linkItem.kind).toBe('link');

    const redditItem = normalizeShareInput({source: 'telegram', target: 'reddit', url: 'https://ugram.dev', title: 'Ugram'});
    expect(redditItem).toMatchObject({
      source: 'telegram',
      target: 'reddit',
      kind:   'link',
      url:    'https://ugram.dev',
      title:  'Ugram'
    });
  });

  it('routes shares to Telegram, switches tab by default, and emits incoming + updated events', async() => {
    const {bridge, mainWindow, multimodal} = createHarness();

    const result = await bridge.share({
      source: 'x',
      target: 'telegram',
      text:   'Check this tweet',
      url:    'https://x.com/user/status/42'
    });

    expect(result.delivered).toBe(true);
    expect(result.item.status).toBe('delivered');
    expect(multimodal.switchMode).toHaveBeenCalledWith('telegram');
    expect(mainWindow.webContents.send).toHaveBeenCalledWith(BRIDGE_CHANNELS.incoming, expect.objectContaining({
      source: 'x',
      target: 'telegram',
      text:   'Check this tweet'
    }));
    expect(mainWindow.webContents.send).toHaveBeenCalledWith(BRIDGE_CHANNELS.updated, expect.objectContaining({
      history: expect.any(Array)
    }));
  });

  it('fetches srcURL images into dataUrl files and enforces the 10MB cap and http(s) scheme', async() => {
    const {bridge, fetchImpl} = createHarness();

    const result = await bridge.share({
      source:    'x',
      target:    'bridge',
      srcURL:    'https://pbs.twimg.com/media/pic.png',
      switchTab: false
    });

    expect(fetchImpl).toHaveBeenCalledWith('https://pbs.twimg.com/media/pic.png');
    expect(result.item.status).toBe('saved');
    expect(result.item.kind).toBe('media');
    expect(result.item.files).toEqual([{
      name:    'pic.png',
      mime:    'image/png',
      dataUrl: `data:image/png;base64,${Buffer.from([137, 80, 78, 71]).toString('base64')}`
    }]);

    // Rejects non-http(s) URLs
    const fileResult = await bridge.share({
      source: 'x',
      target: 'bridge',
      srcURL: 'file:///etc/passwd'
    });
    expect(fileResult.item.files).toHaveLength(0);

    // Skips oversized images (> 10MB)
    fetchImpl.mockResolvedValueOnce({
      ok:          true,
      headers:     new Headers({'content-type': 'image/png', 'content-length': String(MAX_IMAGE_BYTES + 1)}),
      arrayBuffer: async() => new ArrayBuffer(16)
    });
    const hugeResult = await bridge.share({
      source: 'x',
      target: 'bridge',
      srcURL: 'https://example.com/huge.png'
    });
    expect(hugeResult.item.files).toHaveLength(0);
  });

  it('falls back to Electron clipboard when delivering to WhatsApp with no active chat', async() => {
    const {bridge, clipboard, multimodal} = createHarness();
    multimodal.deliverShareToView.mockResolvedValueOnce({
      delivered: false,
      method:    'none',
      reason:    'No active WhatsApp chat is selected'
    });

    const result = await bridge.share({
      source: 'telegram',
      target: 'whatsapp',
      text:   'Meeting at 5pm',
      files:  [{name: 'a.png', mime: 'image/png', dataUrl: 'data:image/png;base64,iVBORw0KGgo='}]
    });

    expect(multimodal.switchMode).toHaveBeenCalledWith('whatsapp');
    expect(result.delivered).toBe(false);
    expect(result.copiedToClipboard).toBe(true);
    expect(result.item.status).toBe('clipboard');
    expect(clipboard.writeText).toHaveBeenCalledWith('Meeting at 5pm');
    expect(clipboard.writeImage).toHaveBeenCalledOnce();
  });

  it('delivers shares to Reddit and falls back to clipboard when unavailable', async() => {
    const {bridge, clipboard, multimodal} = createHarness();

    const okResult = await bridge.share({
      source: 'telegram',
      target: 'reddit',
      title:  'Check this out',
      url:    'https://ugram.dev'
    });
    expect(multimodal.switchMode).toHaveBeenCalledWith('reddit');
    expect(multimodal.deliverShareToView).toHaveBeenCalledWith('reddit', expect.objectContaining({
      target: 'reddit',
      url:    'https://ugram.dev'
    }));
    expect(okResult.delivered).toBe(true);
    expect(okResult.item.status).toBe('delivered');

    multimodal.deliverShareToView.mockResolvedValueOnce({
      delivered: false,
      method:    'clipboard-fallback',
      reason:    'No Reddit composer is visible'
    });
    const fallbackResult = await bridge.share({
      source: 'x',
      target: 'reddit',
      text:   'Reddit fallback text'
    });
    expect(fallbackResult.delivered).toBe(false);
    expect(fallbackResult.copiedToClipboard).toBe(true);
    expect(fallbackResult.item.status).toBe('clipboard');
    expect(clipboard.writeText).toHaveBeenCalledWith('Reddit fallback text');
  });

  it('maintains a 50-item ring buffer and cleans up IPC handlers on destroy', async() => {
    const {bridge, ipcHandlers, ipcMain} = createHarness();

    for(let i = 0; i < MAX_HISTORY_ITEMS + 10; ++i) {
      await bridge.share({source: 'telegram', target: 'bridge', text: `item-${i}`});
    }

    const history = bridge.getHistory();
    expect(history).toHaveLength(MAX_HISTORY_ITEMS);
    expect(history[0].text).toBe(`item-${MAX_HISTORY_ITEMS + 9}`);

    await ipcHandlers.get(BRIDGE_CHANNELS.clearHistory)();
    expect(bridge.getHistory()).toHaveLength(0);

    bridge.destroy();
    expect(ipcMain.removeHandler).toHaveBeenCalledWith(BRIDGE_CHANNELS.share);
    expect(ipcMain.removeHandler).toHaveBeenCalledWith(BRIDGE_CHANNELS.getHistory);
    expect(ipcMain.removeHandler).toHaveBeenCalledWith(BRIDGE_CHANNELS.clearHistory);
    expect(ipcMain.removeHandler).toHaveBeenCalledWith(BRIDGE_CHANNELS.deliver);
  });

  it('preserves sourceAccountId/targetAccountId and switches target account before delivering', async() => {
    const {bridge, multimodal} = createHarness();

    const result = await bridge.share({
      source:          'x',
      sourceAccountId: 'acc-2',
      target:          'whatsapp',
      targetAccountId: 'acc-3',
      text:            'Account targeted message'
    });

    expect(result.item.sourceAccountId).toBe('acc-2');
    expect(result.item.targetAccountId).toBe('acc-3');
    expect(multimodal.switchAccount).toHaveBeenCalledWith('whatsapp', 'acc-3');
    expect(multimodal.switchMode).toHaveBeenCalledWith('whatsapp');
    expect(multimodal.deliverShareToView).toHaveBeenCalledWith(
      'whatsapp',
      expect.objectContaining({target: 'whatsapp', targetAccountId: 'acc-3'}),
      {accountId: 'acc-3'}
    );
  });
});
