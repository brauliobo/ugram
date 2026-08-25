import {expect, initializeE2ELocale, test} from './fixtures';

test('manages device, web, and bot sessions natively in Vue', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await initializeE2ELocale(page);
  await page.evaluate(async(modulePath) => {
    const {mountActiveSessionsE2E} = await import(modulePath);
    mountActiveSessionsE2E();
  }, '/src/vue/settings/activeSessionsE2eHarness.js');

  const current = page.getByTestId('active-session-current');
  const bot = page.locator('[data-testid="active-session-row"][data-business-bot]');
  const session = page.locator('[data-testid="active-session-row"][data-hash="11"]');
  await expect(current).toBeVisible();
  await expect(current).not.toHaveAttribute('role', 'button');
  await expect(page.getByTestId('active-session-row')).toHaveCount(3);
  await expect(page.getByTestId('active-web-session-row')).toHaveCount(2);
  await expect(bot).toBeVisible();

  await bot.click();
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.getSnapshot().openedConnectedBotId)).toBe(73);

  await session.focus();
  await session.press('Enter');
  await expect(page.getByTestId('active-sessions-terminate-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('active-sessions-terminate-dialog')).toHaveCount(0);
  await expect(session).toBeFocused();

  await session.click({button: 'right'});
  await expect(page.getByTestId('active-sessions-context-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('active-sessions-context-menu')).toHaveCount(0);
  await expect(session).toBeFocused();

  await page.evaluate(() => window.__activeSessionsVueE2E.setActiveFailure({type: 'FRESH_RESET_AUTHORISATION_FORBIDDEN'}));
  await session.click({button: 'right'});
  await page.getByTestId('active-sessions-context-terminate').click();
  await page.getByTestId('active-sessions-terminate-dialog-confirm').click();
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.errors)).toContain('RecentSessions.Error.FreshReset');
  await expect(session).toBeVisible();

  await session.click();
  await page.getByTestId('active-sessions-terminate-dialog-confirm').click();
  await expect(session).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.calls.activeSingle)).toEqual(['11', '11']);

  await page.evaluate(() => window.__activeSessionsVueE2E.dispatchBot({
    _: 'connectedBot',
    bot_id: 73,
    date: 1700000000,
    device: 'Updated browser',
    location: 'Updated location'
  }));
  await expect(bot).toContainText('Updated browser');

  await page.evaluate(() => window.__activeSessionsVueE2E.setDeferActiveAll(true));
  await page.getByTestId('active-sessions-terminate-all').click();
  const allDialog = page.getByTestId('active-sessions-terminate-all-dialog');
  const terminateBot = allDialog.locator('input[type="checkbox"]');
  await expect(allDialog.locator('label.active-sessions-dialog-checkbox')).toBeVisible();
  await allDialog.locator('label.active-sessions-dialog-checkbox').click();
  await expect(terminateBot).toBeChecked();
  await page.getByTestId('active-sessions-terminate-all-dialog-confirm').click();
  await expect(page.getByTestId('active-sessions-terminate-all-dialog-confirm')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.calls.activeAll)).toBe(1);
  await page.evaluate(() => window.__activeSessionsVueE2E.releaseActiveAll());
  await expect(page.getByTestId('active-session-row')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.calls.bot)).toEqual(['73']);

  const webSession = page.locator('[data-testid="active-web-session-row"][data-hash="21"]');
  await webSession.click();
  await expect(page.getByTestId('active-web-sessions-terminate-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('active-web-sessions-terminate-dialog')).toHaveCount(0);
  await page.evaluate(() => window.__activeSessionsVueE2E.setWebFailure({message: 'failed'}));
  await webSession.click();
  await page.getByTestId('active-web-sessions-terminate-dialog-confirm').click();
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.errors)).toContain('Error.AnError');
  await expect(webSession).toBeVisible();
  await webSession.click();
  await page.getByTestId('active-web-sessions-terminate-dialog-confirm').click();
  await expect(webSession).toHaveCount(0);

  await page.getByTestId('active-web-sessions-terminate-all').click();
  await page.getByTestId('active-web-sessions-terminate-all-dialog-confirm').click();
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.getSnapshot().webCloseCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__activeSessionsVueE2E.calls.webAll)).toBe(1);

  await page.evaluate(() => window.__activeSessionsVueE2E.destroy());
  await expect(page.locator('.active-sessions-e2e-host, .active-web-sessions-e2e-host')).toHaveCount(0);
  await expect(page.locator('[data-testid$="-dialog-overlay"], #active-sessions-contextmenu')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
