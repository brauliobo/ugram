import {expect, test} from './fixtures';

test('migrates chat administrators with deterministic manager-backed controls', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatAdministratorsE2E} = await import(modulePath);
    mountChatAdministratorsE2E();
  }, '/src/vue/settings/chatAdministratorsE2eHarness.ts');

  await expect(page.getByTestId('chat-administrators-tab')).toHaveAttribute('data-ready', 'true');
  await expect(page.getByTestId('chat-administrators-selector')).toContainText('Preview admin');

  await page.getByTestId('chat-administrator-row').click();
  await page.getByTestId('chat-administrators-add').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatAdministratorsVueE2E.permissionCalls)).toBe(2);
  await expect.poll(() => page.evaluate(() => (window as any).__chatAdministratorsVueE2E.addCalls)).toBe(1);

  await page.getByTestId('chat-administrators-antispam-toggle').evaluate((input) => {
    (input as HTMLInputElement).click();
  });
  await expect.poll(() => page.evaluate(() => (window as any).__chatAdministratorsVueE2E.antiSpamCalls)).toEqual([false]);

  await page.evaluate(() => (window as any).__chatAdministratorsVueE2E.destroy());
  await expect(page.locator('.chat-administrators-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
