import {expect, test} from '../telegram';
import {enablePasscode} from '../host/enablePasscode';
import {openSecretChat, seedContact} from './profile';

async function storedRecords(page) {
  return page.evaluate(async() => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('tweb-account-1');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const names = ['secretChats', 'secretChats__encrypted'];
    const transaction = db.transaction(names);
    const records = await Promise.all(names.map((name) => new Promise((resolve, reject) => {
      const request = transaction.objectStore(name).getAll();
      request.onsuccess = () => resolve(request.result.filter(Boolean).length);
      request.onerror = () => reject(request.error);
    })));
    db.close();
    return records;
  });
}

test('keeps secret messages in the passcode store and clears them when logging out', async({page, telegram, boot}) => {
  const alice = seedContact(telegram);
  const url = await boot([alice]);
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await enablePasscode(page);
  await page.getByRole('navigation', {name: 'Main navigation'}).getByRole('button', {name: 'Chats'}).click();
  const {popup} = await openSecretChat(page);
  await popup.getByText('Start Secret Chat').click();
  await expect(popup).toContainText('Waiting for the other person');
  telegram.secretDevice.accept();
  await expect(popup.locator('.secret-compose input')).toBeEnabled();
  telegram.secretDevice.send('On this device');
  await expect(popup).toContainText('On this device');
  expect(await storedRecords(page)).toEqual([0, 1]);
  await page.goto(url);
  await page.getByTestId('passcode-lock-input').fill('1234');
  await page.getByTestId('passcode-lock-submit').click();
  await expect(page.locator('.chatlist-chat', {hasText: 'Bob'})).toBeVisible();
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Settings'}).click();
  await page.getByTestId('settings-profile-more').click();
  await page.getByTestId('settings-profile-logout').click();
  await page.locator('.popup-confirmation button', {hasText: 'Log Out'}).click();
  await expect(page.locator('#auth-flow-root')).toBeVisible();
  expect(await storedRecords(page)).toEqual([0, 0]);
});
