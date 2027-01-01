import {giftAccount, openGiftPicker} from './setup';
import {expect, test} from '../telegram';

test('opens an active auction, reviews winnings and previews possible upgrade attributes', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const {alice, bob, self, gw} = await giftAccount(bundle, world);
  world.send(bob.id, self, {text: 'Hello'});
  const auction = gw.addAuction('crown', {title: 'Crown Auction'});
  auction.winnings.push({
    _: 'starGiftAuctionAcquiredGift', pFlags: {}, peer: self, date: world.now, bid_amount: 125, round: 1, pos: 1, gift_num: 19
  });
  await boot([alice]);
  await openGiftPicker(page);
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
