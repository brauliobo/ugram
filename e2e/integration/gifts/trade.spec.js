import {giftAccount} from './setup';
import {expect, test} from '../telegram';
import {closeRightSidebar, openGiftsTab} from './profile';

test('lists, reprices and unlists a collectible, then offers and buys on another profile', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const {alice, bob, self, peer, gw, pw} = await giftAccount(bundle, world);
  world.appConfig = {
    stars_stargift_resale_amount_min: 10,
    stars_stargift_resale_amount_max: 10000,
    ton_stargift_resale_amount_min: 1000000,
    ton_stargift_resale_amount_max: 100000000000
  };
  pw.creditStars(alice.id, 500, {title: 'Balance', notify: false});
  world.send(bob.id, self, {text: 'Hello'});
  const mine = gw.addUniqueGift(self, {slug: 'Star-1', num: 1, fromPeer: peer});
  const other = gw.addUniqueGift(peer, {slug: 'Star-2', num: 2, fromPeer: self, resellStars: 150});
  other.gift.offer_min_stars = 50;
  gw.addUniqueGift(peer, {slug: 'Star-3', num: 3, fromPeer: self, resellTon: '1234567890'});
  pw.creditTon(alice.id, 2000000000n, {title: 'Balance', notify: false});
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
  expect(pw.ledger(alice.id).starsBalance).toBe(420);
  await listed.click();
  await page.getByTestId('gift-buy').click();
  const confirm = page.getByTestId('buy-resale-confirm');
  await expect(confirm).toContainText('150');
  other.gift.resell_amount[0].amount = 200;
  await confirm.click();
  await expect(page.getByTestId('buy-resale-gift-popup-content')).toContainText('price changed');
  expect(telegram.requestsOf('payments.sendStarsForm')).toHaveLength(0);
  other.gift.resell_amount[0].amount = 150;
  telegram.failNext('payments.sendStarsForm', 'BALANCE_TOO_LOW');
  await confirm.click();
  await expect(page.getByTestId('buy-resale-gift-popup-content').getByRole('alert')).toContainText('balance is too low');
  expect(pw.ledger(alice.id).starsBalance).toBe(420);
  await confirm.click();
  await expect(info).toHaveCount(0);
  expect(telegram.requestsOf('payments.sendStarsForm')).toHaveLength(2);
  await grid.locator('[data-stargift-grid-item="Star-3"]').click();
  await page.getByTestId('gift-buy').click();
  await expect(confirm).toContainText('1.23456789 GRAM');
  await expect(page.getByTestId('buy-resale-tab-stars')).toHaveCount(0);
  await confirm.click();
  await expect(info).toHaveCount(0);
  expect(pw.ledger(alice.id).tonBalance).toBe(765432110n);
  expect(pw.ledger(alice.id).starsBalance).toBe(270);
});
