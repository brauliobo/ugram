import {randomBytes} from 'node:crypto';
import {expect} from '../telegram';
import {redirectDocument} from '../../../src/tests/telegramApi/world/cdn';

export async function openDocument({page, telegram, boot}, size, options) {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const bytes = randomBytes(size);
  const sent = world.files.media.sendDocument(bob, alice, {fileName: 'notes.bin', mimeType: 'application/octet-stream', bytes});
  redirectDocument(world, sent.message.media.document, options);
  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const doc = page.locator('.bubble .document', {hasText: 'notes.bin'});
  await expect(doc).toBeVisible();
  return {bytes, doc};
}

export async function downloadDocument(page, doc) {
  await doc.click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: /Download/}).click();
}

export async function expectDownloadFailure(page) {
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Settings'}).click();
  await page.getByTestId('settings-row-downloads').click();
  const item = page.getByTestId('downloads-tab').locator('.downloads-item', {hasText: 'notes.bin'});
  await expect(item).toHaveClass(/is-failed/);
}
