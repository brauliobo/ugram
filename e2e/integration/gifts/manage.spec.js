import {giftAccount} from './setup';
import {expect, test} from '../telegram';
import {closeRightSidebar, openGiftsTab} from './profile';

test('reorders collections, converts only unexpired gifts and switches channel gift notifications', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const {alice, bob, self, peer, gw} = await giftAccount(bundle, world);
  const channel = world.addChannel({title: 'Creators', creator: alice, members: [bob]});
  world.send(alice.id, channel.peer, {text: 'Welcome'});
  channel.giftNotificationsEnabled = false;
  gw.addUniqueGift(channel.peer, {slug: 'Star-1', num: 1, fromPeer: peer});
  gw.addRegularGift(self, {id: '1001', fromPeer: peer}).date -= 100 * 86400;
  gw.addRegularGift(self, {id: '1002', fromPeer: peer});
  alice.giftCollections = ['First', 'Second'].map((title, i) => ({
    _: 'starGiftCollection', pFlags: {}, collection_id: i + 1, title, gifts_count: 0, hash: i + 1
  }));
  await boot([alice]);
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Saved Messages'}).click();
  await openGiftsTab(page, 'Saved Messages');
  const grid = page.locator('#column-right .tabs-tab.active [data-testid="stargifts-profile-tab"]');
  await grid.getByRole('tab', {name: 'Second'}).click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Move up'}).click();
  await expect(grid.getByRole('tab').nth(1)).toContainText('Second');
  expect(telegram.requestsOf('payments.reorderStarGiftCollections')[0].params.order).toEqual([2, 1]);
  await grid.locator('[data-stargift-grid-item="1001"]').click();
  const info = page.getByTestId('star-gift-info-popup-content');
  await expect(info).toBeVisible();
  await expect(page.getByTestId('gift-convert')).toHaveCount(0);
  await info.getByRole('button', {name: 'Close'}).click();
  await expect(info).toHaveCount(0);
  const fresh = grid.locator('[data-stargift-grid-item="1002"]');
  await fresh.click();
  await page.getByTestId('gift-convert').click();
  await expect(info).toContainText('permanently removes');
  expect(telegram.requestsOf('payments.convertStarGift')).toHaveLength(0);
  await page.getByTestId('gift-convert-confirm').click();
  await expect(fresh).toHaveCount(0);
  expect(telegram.requestsOf('payments.convertStarGift')).toHaveLength(1);
  await closeRightSidebar(page);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Creators'}).click();
  await openGiftsTab(page, 'Creators');
  const toggle = grid.getByTestId('gift-notifications');
  await expect(toggle).not.toBeChecked();
  await toggle.locator('..').click();
  await expect(toggle).toBeChecked();
  await expect.poll(() => channel.giftNotificationsEnabled).toBe(true);
  expect(telegram.requestsOf('payments.toggleChatStarGiftNotifications')).toHaveLength(1);
});
