import {expect, test} from './fixtures';

const DESKTOP = {
  audioMeta: 16,
  audioTitle: 17,
  caption: 15,
  composer: 17,
  documentMeta: 16,
  documentTitle: 17,
  forwarded: 15,
  heading: 20,
  message: 18,
  popupBody: 18,
  popupTitle: 20,
  profileName: 22,
  rowPreview: 17,
  rowTitle: 18,
  secondary: 16,
  topbar: 18,
  search: 17
};

const MOBILE = {
  ...DESKTOP,
  audioMeta: 15,
  audioTitle: 16,
  caption: 14,
  documentMeta: 15,
  documentTitle: 16,
  popupBody: 17,
  composer: 16,
  forwarded: 14,
  message: 17,
  rowPreview: 16,
  rowTitle: 17,
  secondary: 15,
  search: 16
};

async function mount(page, width, height = 900) {
  await page.setViewportSize({width, height});
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountTypographyE2E} = await import('/src/components/typographyE2eHarness.js');
    mountTypographyE2E();
  });
  await expect(page.getByTestId('typography-e2e')).toBeVisible({timeout: 20_000});
}

async function fontSize(page, testId) {
  return page.getByTestId(testId).evaluate((node) => Number.parseFloat(getComputedStyle(node).fontSize));
}

async function assertScale(page, expected) {
  const entries = {
    audioMeta: 'typography-audio-meta',
    audioTitle: 'typography-audio-title',
    composer: 'typography-composer',
    documentMeta: 'typography-document-meta',
    documentTitle: 'typography-document-title',
    forwarded: 'typography-forwarded',
    heading: 'typography-heading',
    message: 'typography-message',
    popupBody: 'typography-popup-body',
    popupTitle: 'typography-popup-title',
    profileName: 'typography-profile-name',
    rowPreview: 'typography-row-preview',
    rowTitle: 'typography-row-title',
    secondary: 'typography-profile-status',
    topbar: 'typography-topbar-title'
  };
  for(const [role, testId] of Object.entries(entries)) {
    expect(await fontSize(page, testId), role).toBe(expected[role]);
  }
  expect(await fontSize(page, 'typography-folder-label')).toBe(11);
  expect(await fontSize(page, 'typography-folder-badge')).toBe(11);
  expect(await fontSize(page, 'typography-row-date')).toBe(expected.caption);
  expect(await fontSize(page, 'typography-message-time')).toBe(expected.caption);
  expect(await fontSize(page, 'typography-settings-label')).toBe(expected.rowTitle);
  expect(await fontSize(page, 'typography-settings-caption')).toBe(expected.secondary);
  expect(await fontSize(page, 'typography-search')).toBe(expected.search);
}

for(const [width, expected] of [[390, MOBILE], [768, DESKTOP], [1440, DESKTOP], [1920, DESKTOP]]) {
  test(`uses cohesive production typography at ${width}px`, async({page, runtimeErrors}) => {
    await mount(page, width);
    await assertScale(page, expected);
    const layout = await page.evaluate(() => {
      const byId = (id) => document.querySelector(`[data-testid="${id}"]`);
      const clipped = [...document.querySelectorAll('[data-testid^="typography-"]')]
        .filter((node) => node.children.length === 0 && (node.scrollHeight > node.clientHeight + 4 || node.scrollWidth > node.clientWidth + 4))
        .map((node) => node.dataset.testid);
      const title = byId('typography-row-title').getBoundingClientRect();
      const date = byId('typography-row-date').getBoundingClientRect();
      return {
        clipped,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        rowOverlap: title.right > date.left + 1,
        touchHeight: byId('typography-touch-target').getBoundingClientRect().height
      };
    });
    expect(layout.clipped).toEqual([]);
    expect(layout.overflow).toBeLessThanOrEqual(0);
    expect(layout.rowOverlap).toBe(false);
    if(width === 390) expect(layout.touchHeight).toBeGreaterThanOrEqual(44);
    expect(runtimeErrors).toEqual([]);
  });
}

test('preserves wrapping, baselines, and overflow at 200% text and browser zoom', async({page, runtimeErrors}) => {
  await mount(page, 390, 844);
  await page.evaluate(() => window.__typographyE2E.setTextScale(2));
  expect(await fontSize(page, 'typography-message')).toBe(34);
  let metrics = await page.evaluate(() => ({scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth}));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);

  await page.evaluate(() => {
    window.__typographyE2E.setTextScale(1);
    window.__typographyE2E.setZoom(2);
  });
  metrics = await page.evaluate(() => ({scrollWidth: document.documentElement.scrollWidth, width: window.innerWidth}));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width);
  expect(runtimeErrors).toEqual([]);
});

test('keeps the user message-size setting authoritative', async({page, runtimeErrors}) => {
  await mount(page, 1440);
  await page.evaluate(() => window.__typographyE2E.setMessageSize(20));
  expect(await fontSize(page, 'typography-message')).toBe(20);
  expect(await fontSize(page, 'typography-forwarded')).toBe(15);
  expect(runtimeErrors).toEqual([]);
});
