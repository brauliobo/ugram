import {expect, test} from './fixtures';

test.use({serviceWorkers: 'block'});

test('migrates discussion linking, unlinking, creation, retry, navigation, and cleanup without secrets', async({page, runtimeErrors}) => {
  await page.addInitScript(() => {
    const consoleError = console.error.bind(console);
    console.error = (...args) => {
      const message = args.map(String).join(' ');
      if(message.includes('[ACC-1-API]') || message.includes('[MP-MTPROTO]')) return;
      consoleError(...args);
    };

    class OfflineWebSocket extends EventTarget {
      static readonly CONNECTING = 0;
      static readonly OPEN = 1;
      static readonly CLOSING = 2;
      static readonly CLOSED = 3;
      readonly url: string;
      readyState = OfflineWebSocket.CONNECTING;

      constructor(url: string | URL) {
        super();
        this.url = String(url);
      }

      send() {}
      close() {
        this.readyState = OfflineWebSocket.CLOSED;
      }
    }

    Object.defineProperty(window, 'WebSocket', {
      configurable: true,
      value: OfflineWebSocket
    });
  });
  await page.goto('/e2e/chatDiscussionVue.html?test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});

  await expect(page.getByTestId('chat-discussion-tab')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('chat-discussion-row-201')).toBeVisible();
  await expect(page.getByTestId('chat-discussion-row-202')).toBeVisible();
  await expect(page.getByTestId('chat-discussion-create-group')).toBeVisible();

  await page.getByTestId('chat-discussion-row-201').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.linkCalls)).toEqual([201]);
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.linkConfirmations)).toBe(1);
  await expect(page.getByTestId('chat-discussion-create-group')).toHaveCount(0);
  await expect(page.getByTestId('chat-discussion-unlink')).toBeVisible();

  await page.getByTestId('chat-discussion-unlink').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.unlinkCalls)).toEqual([100]);
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.unlinkConfirmations)).toBe(1);
  await expect(page.getByTestId('chat-discussion-row-201')).toBeVisible();

  await page.evaluate(() => (window as any).__chatDiscussionVueE2E.setLinkFailure(true));
  await page.getByTestId('chat-discussion-row-201').click();
  await expect(page.getByTestId('chat-discussion-error')).toBeVisible();
  await expect(page.getByTestId('chat-discussion-tab')).toHaveAttribute('aria-busy', 'false');
  await page.evaluate(() => (window as any).__chatDiscussionVueE2E.setLinkFailure(false));
  await page.getByTestId('chat-discussion-retry').click();
  await expect(page.getByTestId('chat-discussion-tab')).toHaveAttribute('data-ready', 'true');

  await expect(page.getByTestId('chat-discussion-create-group')).toBeVisible();
  await expect(page.getByTestId('chat-discussion-create-group')).toBeEnabled();

  await page.getByTestId('chat-discussion-create-group').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.createdTitle)).toBe('News Chat');
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.linkCalls)).toEqual([201, 201, 203]);
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.removedFromHistory)).toBe(1);
  await expect(page.getByTestId('chat-discussion-row-203')).toBeVisible();

  await page.getByTestId('chat-discussion-row-203').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatDiscussionVueE2E.openedPeerIds)).toEqual([203]);

  await page.evaluate(() => (window as any).__chatDiscussionVueE2E.destroy());
  await expect(page.locator('.chat-discussion-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
