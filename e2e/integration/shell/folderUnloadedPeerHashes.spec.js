import {expect, test} from '../telegram';
import {peerChannel, peerUser} from '../../../src/tests/telegramApi/world/entities';
import {dialogFilters, setDialogFilter} from '../../../src/tests/telegramApi/world/chatlist';

async function replaceEditable(locator, text) {
  await locator.click();
  await locator.press('ControlOrMeta+a');
  await locator.press('Backspace');
  await locator.pressSequentially(text);
}

async function waitForPersistedFolderTitle(page, folderId, expectedTitle) {
  await expect.poll(() => page.evaluate(({folderId, expectedTitle}) => new Promise((resolve) => {
    const req = indexedDB.open('tweb-account-1');
    req.onerror = () => resolve(false);
    req.onsuccess = () => {
      const db = req.result;
      if(!db.objectStoreNames.contains('session')) {
        db.close();
        resolve(false);
        return;
      }
      const tx = db.transaction('session', 'readonly');
      const getReq = tx.objectStore('session').get('filtersArr');
      getReq.onerror = () => {
        db.close();
        resolve(false);
      };
      getReq.onsuccess = () => {
        const list = getReq.result;
        db.close();
        resolve(Array.isArray(list) && list.some((f) => f.id === folderId && f.title?.text === expectedTitle));
      };
    };
  }), {folderId, expectedTitle})).toBe(true);
}

test('preserves access hashes for unloaded folder peers across rename and reload', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const dave = world.addUser({firstName: 'Dave', phone: '15550100004'});
  const news = world.addChannel({title: 'News Channel', creator: dave, members: []});

  world.send(bob.id, peerUser(alice.id), {text: 'Hi Alice'});
  setDialogFilter(world, alice.id, 2, {
    title: 'Follow',
    include_peers: [peerUser(dave.id), peerChannel(news.id)]
  }, {notify: false});

  await boot([alice]);
  await expect(page.locator('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]')).toBeVisible();

  await page.locator('[data-navigation-id="settings"]').click();
  await page.locator('[data-testid="settings-row-folders"]').click();
  await expect(page.locator('[data-testid="chat-folders-tab"][data-ready="true"]')).toBeVisible();

  await page.locator('[data-testid="chat-folder-2"] .folder-category-button').click();
  await expect(page.locator('[data-testid="edit-folder-tab"][data-ready="true"][data-mode="edit"]')).toBeVisible();
  await expect(page.locator('[data-testid="edit-folder-include-count"]')).toHaveText('2');

  await replaceEditable(page.locator('[data-testid="edit-folder-name"]'), 'Reading');
  await page.locator('[data-testid="edit-folder-save"]').click();
  await expect(page.locator('[data-testid="edit-folder-tab"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="chat-folder-2"]')).toContainText('Reading');

  const expectedPeers = [
    {_: 'inputPeerUser', user_id: dave.id, access_hash: world.accessHash(alice.id, dave.id)},
    {_: 'inputPeerChannel', channel_id: news.id, access_hash: world.accessHash(alice.id, news.id)}
  ];
  const normalizePeers = (peers = []) => peers.map((p) => ({...p, access_hash: String(p.access_hash)}));

  const firstUpdate = telegram.requestsOf('messages.updateDialogFilter').find((r) => r.params.id === 2);
  expect(firstUpdate?.error).toBeUndefined();
  expect(normalizePeers(firstUpdate?.params.filter.include_peers)).toEqual(expectedPeers);

  await waitForPersistedFolderTitle(page, 2, 'Reading');
  const holdFilters = telegram.hold('messages.getDialogFilters');
  await page.reload({waitUntil: 'domcontentloaded'});
  await expect(page.locator('body')).not.toHaveAttribute('data-ugram-cold-snapshot', '1');
  await expect(page.locator('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]')).toContainText('Reading');

  await page.locator('[data-navigation-id="settings"]').click();
  await page.locator('[data-testid="settings-row-folders"]').click();
  await expect(page.locator('[data-testid="chat-folders-tab"][data-ready="true"]')).toBeVisible();

  await page.locator('[data-testid="chat-folder-2"] .folder-category-button').click();
  await expect(page.locator('[data-testid="edit-folder-tab"][data-ready="true"][data-mode="edit"]')).toBeVisible();
  await expect(page.locator('[data-testid="edit-folder-include-count"]')).toHaveText('2');

  await replaceEditable(page.locator('[data-testid="edit-folder-name"]'), 'Saved');
  await page.locator('[data-testid="edit-folder-save"]').click();
  await expect(page.locator('[data-testid="edit-folder-tab"]')).toHaveCount(0);
  await expect(page.locator('[data-testid="chat-folder-2"]')).toContainText('Saved');
  holdFilters.release();

  const secondUpdate = telegram.requestsOf('messages.updateDialogFilter').filter((r) => r.params.id === 2)[1];
  expect(secondUpdate?.error).toBeUndefined();
  expect(normalizePeers(secondUpdate?.params.filter.include_peers)).toEqual(expectedPeers);
  expect(dialogFilters(world, alice.id).find((f) => f.id === 2)?.include_peers).toHaveLength(2);
});
