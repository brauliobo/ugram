import {expect, initializeE2ELocale, test} from './fixtures';

const url = '/?vueSmoke=1&test=1&noWorker=1&noServiceWorker=1&noMultipleTransports=1';

test('create-bot popup keeps focus, debounced availability, submit, and close lifecycle', async({page, runtimeErrors}) => {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async() => {
    const {mountCreateBotPopupE2E} = await import('/src/components/popups/miscPopupE2eHarness.js');
    window.__miscPopupController = mountCreateBotPopupE2E();
  });
  const modal = page.getByTestId('create-bot-popup');
  await expect(modal).toBeVisible({timeout: 20_000});
  const name = modal.getByTestId('create-bot-name');
  const username = modal.getByTestId('create-bot-username');
  await name.fill('Example bot');
  await username.fill('example_bot');
  await expect(modal.getByTestId('create-bot-submit')).toBeEnabled({timeout: 5_000});
  await expect(username).toBeFocused();
  await modal.getByTestId('create-bot-submit').click();
  await page.waitForTimeout(300);
  await expect(modal).toHaveCount(0, {timeout: 10_000});
  expect(runtimeErrors).toEqual([]);
});

test('native limit-line slider updates its DOM progress contract', async({page, runtimeErrors}) => {
  await page.goto(url, {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async() => {
    const {mountLimitLineE2E} = await import('/src/components/popups/miscPopupE2eHarness.js');
    mountLimitLineE2E();
  });
  const harness = page.getByTestId('limit-line-harness');
  await expect(harness).toBeVisible({timeout: 20_000});
  const range = harness.locator('input[type="range"]');
  await range.fill('0.75');
  await expect(harness).toHaveAttribute('data-progress', '0.75');
  expect(runtimeErrors).toEqual([]);
});
