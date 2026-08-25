import {expect, initializeE2ELocale, test} from './fixtures';

test('manages a connected bot session with native Vue guards and cleanup', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async(modulePath) => {
    const {mountConnectedBotSessionE2E} = await import(modulePath);
    mountConnectedBotSessionE2E();
  }, '/src/vue/settings/connectedBotSessionE2eHarness.js');

  await expect(page.getByTestId('connected-bot-session-header')).toContainText('Preview bot');
  await expect(page.getByTestId('connected-bot-session-header')).toContainText('@preview_bot');
  await expect(page.getByTestId('connected-bot-session-details')).toContainText('Preview browser');
  await page.getByTestId('connected-bot-session-profile').click();
  await page.getByTestId('connected-bot-session-manage').focus();
  await page.getByTestId('connected-bot-session-manage').press('Enter');
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.profileCalls)).toHaveLength(1);
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.getSnapshot().automationCalls)).toBe(1);

  await page.getByTestId('connected-bot-session-terminate').click();
  await expect(page.getByTestId('connected-bot-session-terminate-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('connected-bot-session-terminate-dialog')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.managerCalls)).toEqual([]);

  await page.getByTestId('connected-bot-session-terminate').click();
  await page.getByTestId('connected-bot-session-terminate-dialog-confirm').click();
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.managerCalls)).toEqual(['73']);

  await page.evaluate(() => window.__connectedBotSessionVueE2E.setUpdateFailure(true));
  await page.getByTestId('connected-bot-session-terminate').click();
  await page.getByTestId('connected-bot-session-terminate-dialog-confirm').click();
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.errors)).toEqual(['Error.AnError']);

  await page.evaluate(() => {
    window.__connectedBotSessionVueE2E.setUpdateFailure(false);
    window.__connectedBotSessionVueE2E.setDeferUpdate(true);
  });
  await page.getByTestId('connected-bot-session-terminate').click();
  await page.getByTestId('connected-bot-session-terminate-dialog-confirm').click();
  await expect(page.getByTestId('connected-bot-session-terminate-dialog-confirm')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.managerCalls)).toHaveLength(3);
  await page.evaluate(() => window.__connectedBotSessionVueE2E.releaseUpdate());
  await expect(page.getByTestId('connected-bot-session-terminate-dialog')).toHaveCount(0);

  await page.evaluate(() => window.__connectedBotSessionVueE2E.dispatchUpdate({
    _: 'connectedBot',
    bot_id: 73,
    date: 1700000000,
    device: 'Updated browser',
    location: 'Updated location'
  }));
  await expect(page.getByTestId('connected-bot-session-details')).toContainText('Updated browser');
  await expect(page.getByTestId('connected-bot-session-details')).toContainText('Updated location');
  await page.evaluate(() => window.__connectedBotSessionVueE2E.dispatchUpdate({
    _: 'connectedBot',
    bot_id: 74,
    date: 1700000000,
    device: 'Other browser',
    location: 'Other location'
  }));
  await expect.poll(() => page.evaluate(() => window.__connectedBotSessionVueE2E.getSnapshot().closeCalls)).toBe(1);

  await page.evaluate(() => window.__connectedBotSessionVueE2E.destroy());
  await expect(page.locator('.connected-bot-session-e2e-host')).toHaveCount(0);
  await expect(page.locator('[data-testid$="-dialog-overlay"]')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
