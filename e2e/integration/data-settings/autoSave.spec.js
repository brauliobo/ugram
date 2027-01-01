import {expect, test} from '../telegram';
import {installElectronHostFake} from '../../../src/tests/fakes/electronHost';

test('saves new photos from an excepted chat to native Downloads and clears exceptions', async({page, telegram, boot}) => {
  await page.addInitScript(installElectronHostFake, {platform: 'linux'});
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Photos'});
  await boot([alice]);
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Settings'}).click();
  await page.getByTestId('settings-row-data').click();
  await page.getByTestId('auto-save-device').click();
  await page.getByTestId('auto-save-add').click();
  await page.locator('[data-testid="pick-user-popup"] [role="option"]', {hasText: 'Bob'}).click();
  await expect(page.getByTestId('auto-save')).toContainText('Bob');
  await page.getByTestId('auto-save-photos').click();
  await expect(page.getByTestId('auto-save-exception')).toContainText('Bob');
  const {params} = await telegram.request('account.saveAutoSaveSettings');
  expect(params.peer.user_id).toBe(bob.id);
  expect(params.settings.pFlags.photos).toBe(true);
  world.files.media.sendPhoto(bob, alice, {caption: 'Sample photo', width: 400, height: 300, minBytes: 4096});
  await expect.poll(() => page.evaluate(() => window.__electronHostLog.savedFiles.length)).toBe(1);
  await page.getByTestId('auto-save-clear').click();
  await page.locator('.popup-confirmation .popup-button', {hasText: 'Delete'}).click();
  await telegram.request('account.deleteAutoSaveExceptions');
  await expect(page.getByTestId('auto-save-exception')).toHaveCount(0);
});
