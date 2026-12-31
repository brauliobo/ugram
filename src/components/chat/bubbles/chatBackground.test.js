import {afterEach, describe, expect, it, vi} from 'vitest';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import rootScope from '@lib/rootScope';
import {createChatBackground} from '@components/chat/bubbles/chatBackground';

describe('chatBackground non-default wallpaper rendering', () => {
  const originalMyId = rootScope.myId;

  afterEach(() => {
    rootScope.myId = originalMyId;
    vi.restoreAllMocks();
  });

  it('renders a non-default wallpaper without throwing and gates canDownload on login state', async() => {
    const calls = [];
    vi.spyOn(ChatBackgroundStore, 'getBackground').mockImplementation((opts) => {
      calls.push(opts);
      return Promise.reject(new Error('cache miss'));
    });

    const theme = {name: 'day', background: {slug: 'custom-slug-1', settings: {pFlags: {}}}};
    const wallPaper = {_: 'wallPaper', slug: 'custom-slug-1', pFlags: {}, settings: {pFlags: {}}};

    // Pre-login: rootScope.myId is 0 -> canDownload must be false
    rootScope.myId = 0;
    let readyResolve;
    const preLoginReady = new Promise((r) => { readyResolve = r; });
    const bgPre = createChatBackground();
    await bgPre.update({
      theme,
      wallPaper,
      transition: 'instant',
      onReady: readyResolve
    });
    await preLoginReady;
    expect(calls).toHaveLength(1);
    expect(calls[0].slug).toBe('custom-slug-1');
    expect(calls[0].canDownload).toBe(false);
    bgPre.destroy();

    // Post-login: rootScope.myId is set -> canDownload must be true
    rootScope.myId = 12345;
    let postReadyResolve;
    const postLoginReady = new Promise((r) => { postReadyResolve = r; });
    const bgPost = createChatBackground();
    await bgPost.update({
      theme,
      wallPaper: {_: 'wallPaper', slug: 'custom-slug-2', pFlags: {}, settings: {pFlags: {blur: true}}},
      transition: 'instant',
      onReady: postReadyResolve
    });
    await postLoginReady;
    expect(calls).toHaveLength(2);
    expect(calls[1].slug).toBe('custom-slug-2');
    expect(calls[1].canDownload).toBe(true);
    expect(calls[1].blur).toBe(true);
    bgPost.destroy();
  });
});
