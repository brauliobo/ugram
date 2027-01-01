import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expect, test} from '../telegram';
import {closeRightSidebar, openGiftsTab} from './profile';

test('lists, reprices and unlists a collectible, then offers and buys on another profile', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const {paymentsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/payments.mjs')).href);
  const {giftsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/gifts.mjs')).href);
  const pw = paymentsWorld(world);
  const gw = giftsWorld(world);
  world.appConfig = {
    stars_stargift_resale_amount_min: 10,
    stars_stargift_resale_amount_max: 10000,
    ton_stargift_resale_amount_min: 1000000,
    ton_stargift_resale_amount_max: 100000000000
  };
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const self = {_: 'peerUser', user_id: alice.id};
  const peer = {_: 'peerUser', user_id: bob.id};
  pw.creditStars(alice.id, 500, {title: 'Balance', notify: false});
  world.send(bob.id, self, {text: 'Hello'});
  const mine = gw.addUniqueGift(self, {slug: 'Star-1', num: 1, fromPeer: peer});
  const other = gw.addUniqueGift(peer, {slug: 'Star-2', num: 2, fromPeer: self, resellStars: 150});
  other.gift.offer_min_stars = 50;
  await boot([alice]);
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Saved Messages'}).click();
  await openGiftsTab(page, 'Saved Messages');
  const info = page.getByTestId('star-gift-info-popup-content');
  const grid = page.locator('#column-right .tabs-tab.active [data-testid="stargifts-profile-tab"]');
  for(const amount of [100, 120, 0]) {
    await grid.locator('[data-stargift-grid-item="Star-1"]').click();
    await page.getByTestId('gift-sell').click();
    if(amount) {
      await page.getByTestId('sell-amount-input').fill(String(amount));
      await page.getByTestId('sell-confirm').click();
    } else await page.getByTestId('sell-unlist').click();
    await expect(info).toHaveCount(0);
    expect(Number(mine.gift.resell_amount?.[0].amount ?? 0)).toBe(amount);
  }
  expect(telegram.requestsOf('payments.updateStarGiftPrice')).toHaveLength(3);
  await closeRightSidebar(page);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Bob'}).click();
  await openGiftsTab(page, 'Bob');
  const listed = grid.locator('[data-stargift-grid-item="Star-2"]');
  await listed.click();
  await page.getByTestId('gift-offer').click();
  await page.getByTestId('offer-amount-input').fill('80');
  await page.getByTestId('offer-submit').click();
  await expect(info).toHaveCount(0);
  const offer = telegram.requestsOf('payments.sendStarGiftOffer')[0].params;
  expect(offer.slug).toBe('Star-2');
  expect(Number(offer.price.amount)).toBe(80);
  await listed.click();
  await page.getByTestId('gift-buy').click();
  const confirm = page.getByTestId('buy-resale-confirm');
  await expect(confirm).toContainText('150');
  other.gift.resell_amount[0].amount = 200;
  await confirm.click();
  await expect(page.getByTestId('buy-resale-gift-popup-content')).toContainText('price changed');
  expect(telegram.requestsOf('payments.sendStarsForm')).toHaveLength(0);
  other.gift.resell_amount[0].amount = 150;
  await confirm.click();
  await expect(info).toHaveCount(0);
  expect(telegram.requestsOf('payments.sendStarsForm')).toHaveLength(1);
  expect(pw.ledger(alice.id).starsBalance).toBe(350);
});
