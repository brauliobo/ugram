import {expect, test} from './fixtures';

test('migrates admin recent actions with deterministic filtering and expansion', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountAdminRecentActionsE2E} = await import(modulePath);
    mountAdminRecentActionsE2E();
  }, '/src/vue/settings/adminRecentActionsE2eHarness.ts');

  const tab = page.getByTestId('admin-recent-actions-tab');
  await expect(tab).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('admin-recent-actions-log-entry')).toContainText('Invites changed');

  const entry = page.getByTestId('admin-recent-actions-log-entry');
  await page.getByTestId('admin-recent-actions-log-message').click();
  await expect(entry).toHaveAttribute('data-expanded', 'false');
  await page.getByTestId('admin-recent-actions-log-message').click();
  await expect(entry).toHaveAttribute('data-expanded', 'true');
  await expect(entry).toContainText('Enabled');

  await page.getByTestId('admin-recent-actions-filter').click();
  await expect(page.getByTestId('admin-recent-actions-filters')).toBeVisible();
  await expect(page.getByTestId('admin-recent-actions-admin-10')).toContainText('Preview admin');
  await page.getByTestId('admin-recent-actions-search').fill('invite');
  await page.getByTestId('admin-recent-actions-admin-10').click();
  await page.getByTestId('admin-recent-actions-apply').click();

  await expect(tab).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('admin-recent-actions-empty')).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__adminRecentActionsVueE2E.lastLogRequest.search)).toBe('invite');
  await expect.poll(() => page.evaluate(() => (window as any).__adminRecentActionsVueE2E.lastLogRequest.admins)).toEqual([]);

  await page.getByTestId('admin-recent-actions-filter').click();
  await page.getByTestId('admin-recent-actions-reset').click();
  await expect(page.getByTestId('admin-recent-actions-log-entry')).toContainText('Invites changed');

  await page.getByTestId('admin-recent-actions-view-chat').click();
  await expect.poll(() => page.evaluate(() => (window as any).__adminRecentActionsVueE2E.viewChatCalls)).toBe(1);

  await page.evaluate(() => (window as any).__adminRecentActionsVueE2E.destroy());
  await expect(page.locator('.admin-recent-actions-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
