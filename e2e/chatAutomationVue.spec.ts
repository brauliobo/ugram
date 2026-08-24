import {expect, test} from './fixtures';

test('chat automation manages a connected bot without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountChatAutomationE2E} = await import(modulePath);
    mountChatAutomationE2E();
  }, '/src/vue/settings/chatAutomationE2eHarness.ts');

  await expect(page.getByTestId('chat-automation-tab')).toBeVisible();
  await expect(page.getByTestId('chat-automation-bot-dialog')).toContainText('Preview bot');
  await expect(page.getByTestId('chat-automation-permissions')).toBeVisible();

  await page.getByTestId('chat-automation-remove-bot').click();
  await expect(page.getByTestId('chat-automation-bot-input')).toBeVisible();
  await page.getByTestId('chat-automation-bot-input').fill('candidate_bot');
  await expect.poll(() => page.evaluate(() => (window as any).__chatAutomationVueE2E.searchCalls)).toEqual(['candidate_bot']);
  await page.getByTestId('chat-automation-add-bot').click();
  await expect(page.getByTestId('chat-automation-bot-dialog')).toContainText('Candidate bot');
  await expect(page.getByTestId('chat-automation-permissions')).toBeVisible();

  await page.getByTestId('chat-automation-access').locator('input[type="radio"]').nth(1).check();
  await page.getByTestId('chat-automation-included-chats').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatAutomationVueE2E.pickerCalls.length)).toBe(1);
  await page.evaluate(() => (window as any).__chatAutomationVueE2E.selectRecipients([101], ['contacts']));
  await expect(page.getByTestId('chat-automation-included-chats')).toContainText('Users');

  const cancelled = await page.evaluate(() => (window as any).__chatAutomationVueE2E.requestClose());
  expect(cancelled).toBe(false);
  await expect.poll(() => page.evaluate(() => (window as any).__chatAutomationVueE2E.cancelCalls)).toBe(1);

  await page.getByTestId('chat-automation-save').click();
  await expect.poll(() => page.evaluate(() => (window as any).__chatAutomationVueE2E.managerCalls.length)).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__chatAutomationVueE2E.closed)).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as any).__chatAutomationVueE2E.managerCalls[0].recipients.users)).toEqual([101]);

  await page.evaluate(() => (window as any).__chatAutomationVueE2E.destroy());
  await expect(page.locator('.chat-automation-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
