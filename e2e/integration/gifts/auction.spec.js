import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expect, test} from '../telegram';

test('opens an active auction, reviews winnings and previews possible upgrade attributes', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const {giftsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/gifts.mjs')).href);
  const gw = giftsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const self = {_: 'peerUser', user_id: alice.id};
  world.send(bob.id, self, {text: 'Hello'});
  const auction = gw.addAuction('crown', {title: 'Crown Auction'});
  auction.winnings.push({
    _: 'starGiftAuctionAcquiredGift', pFlags: {}, peer: self, date: world.now, bid_amount: 125, round: 1, pos: 1, gift_num: 19
  });
  await boot([alice]);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Bob'}).click();
  await page.locator('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Send a Gift'}).click();
  await page.getByRole('button', {name: 'Active gift auctions'}).click();
  await page.getByRole('button', {name: 'Crown Auction'}).click();
  const popup = page.getByTestId('star-gift-auction-popup-content');
  await popup.getByRole('button', {name: 'Gifts won'}).click();
  await expect(popup).toContainText('#19');
  await expect(popup).toContainText('125');
  await popup.getByRole('button', {name: 'Possible upgrade attributes'}).click();
  await expect(popup).toContainText('Sapphire');
  expect(telegram.requestsOf('payments.getStarGiftActiveAuctions')).toHaveLength(1);
  for(const method of ['payments.getStarGiftAuctionAcquiredGifts', 'payments.getStarGiftUpgradeAttributes']) {
    expect(String(telegram.requestsOf(method)[0].params.gift_id)).toBe(auction.gift.id);
  }
});
