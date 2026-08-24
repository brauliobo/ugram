import {expect, test} from './fixtures';

test('migrates chat visibility, join requests, and no-forward controls without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatTypeE2E} = await import(modulePath);
    mountChatTypeE2E();
  }, '/src/vue/settings/chatTypeE2eHarness.ts');

  await expect(page.getByTestId('chat-type-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('chat-type-public').evaluate((input) => (input as HTMLInputElement).click());
  await page.getByTestId('chat-type-join-request').evaluate((input) => (input as HTMLInputElement).click());
  await page.getByTestId('chat-type-no-forwards').evaluate((input) => (input as HTMLInputElement).click());
  await expect.poll(() => page.evaluate(() => (window as any).__chatTypeVueE2E.noForwardsCalls)).toEqual([true]);
  await page.getByTestId('chat-type-apply').click();

  await expect.poll(() => page.evaluate(() => (window as any).__chatTypeVueE2E.migrateCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__chatTypeVueE2E.privateCalls)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__chatTypeVueE2E.joinRequestCalls)).toEqual([true]);
  await expect.poll(() => page.evaluate(() => (window as any).__chatTypeVueE2E.closed)).toBe(1);

  await page.evaluate(() => (window as any).__chatTypeVueE2E.destroy());
  await expect(page.locator('.chat-type-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
