import {expect, test} from './fixtures';

test('migrates invite-link filtering, CRUD, detail navigation, and Edit Chat saves without secrets', async({page, runtimeErrors}) => {
  await page.goto('/?vueSmoke=1', {waitUntil: 'domcontentloaded'});
  await page.evaluate(async(modulePath) => {
    const {mountInviteLinksFamilyE2E} = await import(modulePath);
    mountInviteLinksFamilyE2E();
  }, '/src/vue/settings/inviteLinksEditChatE2eHarness.ts');

  const links = page.getByTestId('chat-invite-links-tab');
  await expect(links).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('chat-invite-links-filter').fill('Second');
  await expect(page.getByTestId('chat-invite-link-row-https://t.me/+second')).toBeVisible();
  await expect(page.getByTestId('chat-invite-link-row-https://t.me/+first')).toHaveCount(0);
  await page.getByTestId('chat-invite-links-create').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.createCalls)).toBe(1);

  await page.getByTestId('chat-invite-links-filter').fill('First');
  await page.getByTestId('chat-invite-link-row-https://t.me/+first').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.detailCalls)).toBe(1);
  await page.getByTestId('chat-invite-link-revoke').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.revokeCalls)).toBe(1);
  await page.getByTestId('chat-invite-links-filter').fill('Revoked');
  await page.getByTestId('chat-invite-link-delete').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.deleteCalls)).toBe(1);

  await page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.destroy());
  await page.evaluate(async(modulePath) => {
    const {mountChatInviteLinkE2E} = await import(modulePath);
    mountChatInviteLinkE2E();
  }, '/src/vue/settings/inviteLinksEditChatE2eHarness.ts');
  await expect(page.getByTestId('chat-invite-link-tab')).toBeVisible();
  await page.getByTestId('chat-invite-link-search').fill('ada');
  await expect(page.getByTestId('chat-invite-importer-42')).toBeVisible();
  await page.getByTestId('chat-invite-approve-42').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.approved)).toEqual([[42, true]]);
  await page.getByTestId('chat-invite-link-share').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.detailCalls)).toBe(2);

  await page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.destroy());
  await page.evaluate(async(modulePath) => {
    const {mountEditChatInviteLinkE2E} = await import(modulePath);
    mountEditChatInviteLinkE2E();
  }, '/src/vue/settings/inviteLinksEditChatE2eHarness.ts');
  await expect(page.getByTestId('edit-chat-invite-link-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('edit-chat-invite-link-title').fill('Created in Vue');
  await page.getByTestId('edit-chat-invite-link-save').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.createCalls)).toBe(2);
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.exported.title)).toBe('Created in Vue');

  await page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.destroy());
  await page.evaluate(async(modulePath) => {
    const {mountEditChatE2E} = await import(modulePath);
    mountEditChatE2E();
  }, '/src/vue/settings/inviteLinksEditChatE2eHarness.ts');
  await expect(page.getByTestId('edit-chat-tab')).toHaveAttribute('data-ready', 'true');
  await page.getByTestId('edit-chat-open-invite-links').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.openInviteLinksCalls)).toBe(1);
  await page.getByTestId('edit-chat-title').fill('Renamed channel');
  await page.getByTestId('edit-chat-about').fill('Updated description');
  await page.getByTestId('edit-chat-save').click();
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.chatTitleCalls)).toEqual(['Renamed channel']);
  await expect.poll(() => page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.chatAboutCalls)).toEqual(['Updated description']);

  await page.evaluate(() => (window as any).__inviteLinksEditChatVueE2E.destroy());
  await expect(page.locator('.invite-links-family-e2e-host, .chat-invite-link-e2e-host, .edit-chat-invite-link-e2e-host, .edit-chat-e2e-host')).toHaveCount(0);
  expect(runtimeErrors).toEqual([]);
});
