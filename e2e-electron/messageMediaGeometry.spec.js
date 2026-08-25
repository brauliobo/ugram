import {expect, test} from '@playwright/test';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {launchElectron} from './launch.js';

const APP_URL = 'http://127.0.0.1:8102/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';
const SCREENSHOT_VIEWPORT = {width: 1459, height: 949};
const ELECTRON_CONTENT_REQUEST = {width: SCREENSHOT_VIEWPORT.width - 1, height: SCREENSHOT_VIEWPORT.height - 1};

function getElectronEnvironment() {
  const environment = {
    ...process.env,
    ELECTRON_DEV_SERVER_URL: APP_URL,
    UGRAM_ELECTRON_DEV_CONTROL: '0'
  };

  delete environment.ELECTRON_RUN_AS_NODE;
  return environment;
}

test('keeps an outgoing forwarded video within its media bubble and above the composer', async() => {
  const userDataDirectory = await mkdtemp(path.join(tmpdir(), 'ugram-electron-media-'));
  const electronApp = await launchElectron({
    args: ['.', `--user-data-dir=${userDataDirectory}`],
    env: getElectronEnvironment()
  });
  const runtimeErrors = [];

  try {
    const page = await electronApp.firstWindow();
    page.on('console', (message) => {
      if(message.type() === 'error') runtimeErrors.push(message.text());
    });
    page.on('pageerror', (error) => runtimeErrors.push(error.stack || error.message));
    await page.waitForLoadState('domcontentloaded');
    await electronApp.evaluate(({BrowserWindow}, viewport) => {
      BrowserWindow.getAllWindows()[0].setContentSize(viewport.width, viewport.height);
    }, ELECTRON_CONTENT_REQUEST);
    await page.setViewportSize(ELECTRON_CONTENT_REQUEST);

    await page.evaluate(async() => {
      const {mountForwardedMediaGeometryE2E} = await import('/src/components/chat/messageGeometryE2eHarness.js');
      const harness = mountForwardedMediaGeometryE2E();
      await harness.ready;
    });
    await expect(page.getByTestId('forwarded-media-geometry-e2e')).toBeVisible({timeout: 20_000});

    const geometry = await page.evaluate(() => {
      const bounds = (selector) => document.querySelector(selector).getBoundingClientRect();
      const bubble = bounds('[data-testid="forwarded-video-message"] .bubble-content-wrapper');
      const composer = bounds('[data-testid="forwarded-media-composer"]');
      const lane = bounds('[data-testid="forwarded-media-lane"]');
      const media = bounds('[data-testid="forwarded-video-message"] [data-testid="message-attachment"]');
      const root = document.querySelector('[data-testid="forwarded-media-geometry-e2e"]');
      return {
        bubble: {bottom: bubble.bottom, left: bubble.left, right: bubble.right, width: bubble.width},
        bubbleMax: Number.parseFloat(getComputedStyle(root).getPropertyValue('--message-bubble-max-width')),
        composer: {top: composer.top},
        documentWidth: document.documentElement.scrollWidth,
        lane: {left: lane.left, right: lane.right},
        media: {height: media.height, right: media.right, width: media.width},
        viewport: {height: window.innerHeight, width: window.innerWidth}
      };
    });

    expect(geometry.viewport).toEqual(SCREENSHOT_VIEWPORT);
    expect(geometry.bubble.width).toBeLessThanOrEqual(geometry.bubbleMax + 1);
    expect(geometry.bubble.right).toBeCloseTo(geometry.lane.right, 0);
    expect(geometry.bubble.left).toBeGreaterThanOrEqual(geometry.lane.left - 1);
    expect(geometry.media.right).toBeCloseTo(geometry.bubble.right, 0);
    expect(geometry.media.width / geometry.media.height).toBeCloseTo(430 / 242, 2);
    expect(geometry.bubble.bottom).toBeLessThanOrEqual(geometry.composer.top);
    expect(geometry.documentWidth).toBeLessThanOrEqual(SCREENSHOT_VIEWPORT.width);
    expect(runtimeErrors).toEqual([]);

    await page.evaluate(() => window.__forwardedMediaGeometryE2E.destroy());
  } finally {
    await electronApp.close();
    await rm(userDataDirectory, {recursive: true, force: true});
  }
});
