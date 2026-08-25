import {expect, test} from './fixtures';

const url = '/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

async function mount(page) {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await page.evaluate(async() => {
    const {mountProfileDetailViewerE2E} = await import('/src/components/mediaViewer/profileDetailViewerE2eHarness.js');
    mountProfileDetailViewerE2E();
  });
}

test('opens avatar photos, navigates, closes with Escape, and cleans repeated mounts', async({page, runtimeErrors}) => {
  await mount(page);
  const viewer = page.getByTestId('profile-detail-viewer');
  await expect(viewer).toBeVisible({timeout: 20_000});
  await expect(page.getByTestId('profile-avatar-viewer')).toBeVisible();
  await expect(page.getByTestId('profile-detail-viewer-next')).toBeEnabled();
  await page.getByTestId('profile-detail-viewer-next').click();
  await expect(viewer).toContainText('2 of 2');
  await page.keyboard.press('Escape');
  await expect(viewer).toHaveCount(0);
  await page.evaluate(() => window.__profileDetailViewerE2E.showAvatar());
  await expect(page.getByTestId('profile-detail-viewer')).toBeVisible();
  await page.evaluate(() => window.__profileDetailViewerE2E.showAvatar());
  await expect(page.locator('[data-vue-mount-owner="profile-detail-viewer"]')).toHaveCount(1);
  expect(runtimeErrors).toEqual([]);
});

test('renders pinned gift detail in the same full-screen shell and closes on backdrop', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__profileDetailViewerE2E.showGift());
  const viewer = page.getByTestId('profile-detail-viewer');
  await expect(page.getByTestId('profile-gift-viewer')).toBeVisible({timeout: 20_000});
  await expect(viewer).toContainText('Rose');
  await expect(viewer).toContainText('Pinned gift');
  await viewer.locator('.profile-detail-viewer-backdrop').click({position: {x: 1, y: 1}});
  await expect(viewer).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

