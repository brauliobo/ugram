import {expect, test as base} from '@playwright/test';

const SOURCE = /components\/popups\/(?:PickUser|pickUser|vuePopupLifecycle)/;
const test = base.extend({
  runtimeErrors: async({page}, use) => {
    const errors = [];
    page.on('console', (message) => {
      if(message.type() === 'error' && SOURCE.test(message.text())) errors.push(message.text());
    });
    page.on('pageerror', (error) => {
      const message = error.stack || error.message;
      if(SOURCE.test(message)) errors.push(message);
    });
    await use(errors);
    expect(errors).toEqual([]);
  }
});

async function mount(page) {
  await page.goto('/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1', {waitUntil: 'domcontentloaded'});
  await expect.poll(async() => {
    return (await page.locator('#auth-flow-root').count()) > 0 ||
      await page.locator('#page-chats').isVisible();
  }).toBe(true);
  await page.evaluate(async() => {
    const {mountPickUserE2E} = await import('/src/components/popups/pickUserE2eHarness.js');
    mountPickUserE2E();
  });
}

test('keeps focus, keyboard multi-selection, submission, and accessibility native', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__pickUserE2E.show());
  const popup = page.getByTestId('fixture-pick-user');
  await expect(popup).toBeVisible();
  await expect(popup).toHaveAttribute('role', 'dialog');
  await expect(popup).toHaveAttribute('aria-modal', 'true');
  await expect(popup.getByRole('heading', {name: /Share to/i})).toBeVisible();
  const search = popup.locator('.selector-search-input');
  await expect(search).toBeFocused();
  await search.press('ArrowDown');
  const recipient = popup.locator('.selector-recipient-grid-card').first();
  await expect(recipient).toBeFocused();
  await recipient.press('Enter');
  await expect(recipient).toHaveAttribute('aria-pressed', 'true');
  await expect(popup).toBeVisible();
  await popup.getByRole('button', {name: /Send/i}).click();
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId('pick-user-launcher')).toBeFocused();
  await expect.poll(() => page.evaluate(() => window.__pickUserE2E.snapshot().calls)).toContainEqual(expect.stringMatching(/^select:/));
  expect(runtimeErrors).toEqual([]);
});

test('clears search before Escape dismissal and restores focus', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__pickUserE2E.show());
  const popup = page.getByTestId('fixture-pick-user');
  const search = popup.locator('.selector-search-input');
  await search.fill('saved');
  await page.waitForTimeout(250);
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(popup).toBeVisible();
  await search.press('Escape');
  await expect(popup).toHaveCount(0);
  await expect(page.getByTestId('pick-user-launcher')).toBeFocused();
  expect(runtimeErrors).toEqual([]);
});

test('submits a single selection immediately and closes from the backdrop', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__pickUserE2E.show({multi: false}));
  let popup = page.getByTestId('fixture-pick-user');
  await popup.locator('.selector-recipient-grid-card').first().click();
  await expect(popup).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__pickUserE2E.snapshot().calls)).toContainEqual(expect.stringMatching(/^select:/));

  await page.evaluate(() => window.__pickUserE2E.show());
  popup = page.getByTestId('fixture-pick-user');
  const overlay = page.getByTestId('fixture-pick-user-overlay');
  await overlay.click({position: {x: 4, y: 4}});
  await expect(popup).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});

test('mirrors the dialog in RTL', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__pickUserE2E.show({rtl: true}));
  const popup = page.getByTestId('fixture-pick-user');
  await expect(popup).toHaveAttribute('dir', 'rtl');
  const close = await popup.getByRole('button', {name: /Close/i}).boundingBox();
  const title = await popup.getByRole('heading').boundingBox();
  expect(close.x).toBeGreaterThan(title.x);
  expect(runtimeErrors).toEqual([]);
});

test('renders the custom forwarding footer through Vue data and actions', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__pickUserE2E.show({customFooter: true}));
  const popup = page.getByTestId('fixture-pick-user');
  await popup.locator('.selector-recipient-grid-card').click();
  const input = popup.locator('.simple-message-input-input').first();
  await input.fill('Forward note');
  await expect(popup.locator('.simple-message-input-confirm-inner')).toContainText('6');
  await popup.getByRole('button', {name: /Send/i}).click();
  await expect(popup).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__pickUserE2E.snapshot().calls)).toContain('footer-send');
  expect(runtimeErrors).toEqual([]);
});

test('filters recipients through Vue-native folder tabs', async({page, runtimeErrors}) => {
  await mount(page);
  await page.evaluate(() => window.__pickUserE2E.show({folders: true}));
  const filters = page.getByTestId('forward-share-folder-filters');
  const work = filters.getByRole('tab', {name: 'Work'});
  await expect(filters.getByRole('tab', {name: 'All Chats'})).toHaveAttribute('aria-selected', 'true');
  await work.click();
  await expect(work).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => page.evaluate(() => window.__pickUserE2E.snapshot().calls)).toContain('folder:2');
  expect(runtimeErrors).toEqual([]);
});

for(const viewport of [
  {name: 'phone', width: 390, height: 844},
  {name: 'tablet', width: 820, height: 1180}
]) {
  test(`keeps the picker inside ${viewport.name} geometry`, async({page, runtimeErrors}) => {
    await page.setViewportSize(viewport);
    await mount(page);
    await page.evaluate(() => window.__pickUserE2E.show());
    const box = await page.getByTestId('fixture-pick-user').boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
    await page.keyboard.press('Escape');
    expect(runtimeErrors).toEqual([]);
  });
}
