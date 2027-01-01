import {buffer as readDownload} from 'node:stream/consumers';
import {expect, test} from '../telegram';

test('sends an encrypted attachment and decrypts it after reload', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  telegram.world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hello Alice'});
  await page.setViewportSize({width: 390, height: 844});
  await boot([alice]);
  const popup = page.locator('.secret-chat');
  async function open() {
    await page.locator('[data-profile-action="more"]').click();
    await page.locator('.profile-more-menu button', {hasText: 'Secret Chat'}).click();
  }
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await page.locator('.chat.active .chat-info .peer-title', {hasText: 'Bob'}).click();
  await open();
  await popup.getByText('Start Secret Chat').click();
  await expect(popup).toContainText('Waiting for the other person');
  telegram.secretDevice.accept();
  await popup.getByText('Encryption Key').click();
  await expect(popup.locator('.secret-picture')).toBeVisible();
  await page.screenshot({path: '/tmp/ugram-gaps/secret-chats/key.png'});
  await popup.getByText('Back', {exact: true}).click();
  const buffer = Buffer.from('A note for the two of us');
  const chooser = page.waitForEvent('filechooser');
  await popup.getByRole('button', {name: 'Attach'}).click();
  await (await chooser).setFiles({name: 'note.txt', mimeType: 'text/plain', buffer});
  await expect(popup).toContainText('note.txt');
  expect(telegram.requestsOf('messages.uploadEncryptedFile')).toHaveLength(1);
  expect(telegram.requestsOf('messages.sendEncryptedFile')).toHaveLength(1);
  expect(telegram.secretDevice.encryptedFile.includes(buffer)).toBe(false);
  expect(telegram.secretDevice.plainFile.equals(buffer)).toBe(true);
  await page.screenshot({path: '/tmp/ugram-gaps/secret-chats/media.png'});
  await page.emulateMedia({colorScheme: 'dark'});
  await page.reload();
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await open();
  await expect(popup).toContainText('note.txt');
  await expect(popup.locator('.secret-compose input')).toBeEnabled();
  await page.screenshot({path: '/tmp/ugram-gaps/secret-chats/reload.png'});
  await expect(page.locator('html')).toHaveClass(/night/);
  const download = page.waitForEvent('download');
  await popup.getByText('note.txt').click();
  expect((await readDownload(await (await download).createReadStream())).equals(buffer)).toBe(true);
});
