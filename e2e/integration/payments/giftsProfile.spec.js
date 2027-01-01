import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {expect, test} from '../telegram';

async function openGiftsTab(page, chatTitle) {
  await expect(page.locator('.chat.active .topbar')).toContainText(chatTitle);
  const toggleBtn = page.locator('.chat.active [data-testid="chat-topbar-sidebar-toggle"]');
  if((await toggleBtn.getAttribute('aria-pressed')) !== 'true') {
    await toggleBtn.click();
  }
  const giftsPane = page.locator('#column-right .sidebar-slider-item.tabs-tab.active [data-testid="stargifts-profile-tab"]');
  const activeTab = page.locator('#column-right .sidebar-slider-item.tabs-tab.active .search-super-tabs .menu-horizontal-div-item', {hasText: 'Gifts'});
  await expect(giftsPane.or(activeTab).first()).toBeVisible();
  if(!(await giftsPane.isVisible().catch(() => false))) {
    await activeTab.evaluate((el) => el.click());
  }
  await expect(giftsPane).toBeVisible();
}

async function closeRightSidebar(page) {
  const rightTab = page.locator('#column-right .sidebar-slider-item.tabs-tab.active');
  const closeBtn = rightTab.locator('.sidebar-close-button');
  if(await closeBtn.isVisible().catch(() => false)) {
    await closeBtn.click();
    await expect(rightTab).toBeHidden();
  }
}

async function assertNoObjectLeak(locator) {
  const text = await locator.textContent();
  expect(text).not.toContain('[object ');
}

test('Y04: manages profile gifts across collections, pin, upgrade, auction, craft, wear, offers, ChooseGiftPopup, and paid personal + channel transfers', async({page, bundle, telegram, boot}) => {
  const {world} = telegram;
  const {paymentsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/payments.mjs')).href);
  const {giftsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/gifts.mjs')).href);
  const pw = paymentsWorld(world);
  const gw = giftsWorld(world);

  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.premium = true;
  const bob = world.addUser({firstName: 'Bob', username: 'bob_collect', phone: '15550100002'});
  alice.contacts.add(bob.id);
  pw.creditStars(alice.id, 500, {title: 'Initial Balance', notify: false});

  const bobPeer = {_: 'peerUser', user_id: bob.id};
  const alicePeer = {_: 'peerUser', user_id: alice.id};
  const creators = world.addChannel({title: 'Creators', creator: alice, members: [bob], username: 'creators'});
  world.send(alice.id, creators.peer, {text: 'Welcome to Creators'});

  const golden = gw.addUniqueGift(alicePeer, {
    giftId: '2001',
    title: 'Golden Star',
    slug: 'GoldenStar-10',
    num: 10,
    fromPeer: bobPeer,
    transferStars: 0,
    craftChancePermille: 150
  });
  const silver = gw.addUniqueGift(alicePeer, {
    giftId: '2001',
    title: 'Silver Star',
    slug: 'SilverStar-11',
    num: 11,
    fromPeer: bobPeer,
    transferStars: 0
  });
  gw.addUniqueGift(alicePeer, {
    giftId: '2002',
    title: 'Ruby Star',
    slug: 'RubyStar-14',
    num: 14,
    fromPeer: bobPeer,
    transferStars: 25
  });
  gw.addRegularGift(alicePeer, {
    id: '1002',
    title: 'Heart Locket',
    stars: 50,
    convertStars: 42,
    upgradeStars: 25,
    fromPeer: bobPeer,
    canUpgrade: true,
    auctionSlug: 'crown-auction'
  });
  gw.addAuction('crown-auction', {title: 'Crown Auction', minBidAmount: 100, giftsLeft: 10});
  gw.addUniqueGift(creators.peer, {
    giftId: '2003',
    title: 'Channel Star',
    slug: 'ChannelStar-20',
    num: 20,
    fromPeer: bobPeer,
    transferStars: 30
  });
  gw.addUniqueGift(bobPeer, {
    giftId: '2004',
    title: 'Bob Badge',
    slug: 'BobBadge-1',
    num: 1,
    fromPeer: alicePeer,
    transferStars: 0
  });

  // Purchase offers in Bob <-> Alice DM: one to reject, one to accept for SilverStar-11, and one already expired (no buttons).
  world.send(bob.id, alicePeer, {
    action: {
      _: 'messageActionStarGiftPurchaseOffer',
      pFlags: {},
      gift: golden.gift,
      price: {_: 'starsAmount', amount: 80, nanos: 0},
      expires_at: world.now + 7200
    }
  });
  world.send(bob.id, alicePeer, {
    action: {
      _: 'messageActionStarGiftPurchaseOffer',
      pFlags: {},
      gift: silver.gift,
      price: {_: 'starsAmount', amount: 120, nanos: 0},
      expires_at: world.now + 7200
    }
  });
  world.send(bob.id, alicePeer, {
    action: {
      _: 'messageActionStarGiftPurchaseOffer',
      pFlags: {},
      gift: golden.gift,
      price: {_: 'starsAmount', amount: 45, nanos: 0},
      expires_at: world.now - 60
    }
  });

  await boot([alice]);

  // 1) Offer bubbles: Reject first offer, Accept second offer (SilverStar-11 transfers to Bob), expired offer has no actions.
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const offerBubbles = page.locator('.bubble.service', {hasText: 'offered you'});
  await expect(offerBubbles.nth(2)).toContainText('This offer has expired.');
  await expect(offerBubbles.nth(2).locator('.reply-markup-button')).toHaveCount(0);
  await expect(offerBubbles.first().locator('.reply-markup-button', {hasText: 'Reject'})).toBeVisible();
  await offerBubbles.first().locator('.reply-markup-button', {hasText: 'Reject'}).click();
  await page.locator('.popup-confirmation button', {hasText: 'Reject'}).click();
  await expect(offerBubbles.first()).toContainText('This offer was rejected.');

  await offerBubbles.nth(1).locator('.reply-markup-button', {hasText: 'Accept'}).click();
  const transferModal = page.getByTestId('transfer-star-gift-popup');
  await expect(transferModal).toBeVisible();
  await assertNoObjectLeak(transferModal);
  await page.getByTestId('transfer-gift-confirm').click();
  await expect(transferModal).toHaveCount(0);
  await expect(offerBubbles.nth(1)).toContainText('This offer was accepted.');

  // 2) Open Alice's own profile -> Gifts tab (via Saved Messages).
  await page.locator('.sidebar-tools-button').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Saved Messages'}).click();
  await openGiftsTab(page, 'Saved Messages');

  const profileTab = page.locator('#column-right .sidebar-slider-item.tabs-tab.active [data-testid="stargifts-profile-tab"]');
  await expect(profileTab.locator('[data-stargift-grid-item="GoldenStar-10"] .stargifts-item-backdrop')).toBeVisible();
  await expect(profileTab.locator('[data-stargift-grid-item="RubyStar-14"]')).toBeVisible();

  // Create collection "Rare" from sidebar menu, add GoldenStar-10 via ChooseGiftPopup, rename to "Top", then delete.
  await page.locator('#column-right .sidebar-slider-item.tabs-tab.active .sidebar-header .btn-menu-toggle').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Add Collection'}).click();
  await page.locator('.popup-confirmation .input-field-input').fill('Rare');
  await page.locator('.popup-confirmation button', {hasText: 'Create'}).click();
  await expect(profileTab.locator('[role="tab"]', {hasText: 'Rare'})).toBeVisible();
  await expect(profileTab.locator('.stargift-collection-add')).toBeVisible();

  await profileTab.locator('button', {hasText: 'Add Gifts'}).click();
  const choosePopup = page.getByTestId('choose-gift-popup-content');
  await expect(choosePopup).toBeVisible();
  await assertNoObjectLeak(choosePopup);
  await choosePopup.locator('[data-stargift-grid-item="GoldenStar-10"]').click();
  await choosePopup.locator('button', {hasText: 'Confirm'}).click();
  await expect(choosePopup).toHaveCount(0);
  await expect(profileTab.locator('[data-stargift-grid-item="GoldenStar-10"]')).toBeVisible();

  await profileTab.locator('[role="tab"]', {hasText: 'Rare'}).click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Edit Name'}).click();
  await page.locator('.popup-confirmation input, .popup-confirmation [contenteditable]').first().fill('Top');
  await page.locator('.popup-confirmation button', {hasText: 'Edit'}).click();
  await expect(profileTab.locator('[role="tab"]', {hasText: 'Top'})).toBeVisible();

  await profileTab.locator('[role="tab"]', {hasText: 'Top'}).click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Delete'}).click();
  await page.locator('.popup-confirmation button', {hasText: 'Delete'}).click();
  await expect(profileTab.locator('[role="tab"]', {hasText: 'Top'})).toHaveCount(0);

  // Pin and wear GoldenStar-10.
  await profileTab.locator('[data-stargift-grid-item="GoldenStar-10"]').click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Pin'}).click();
  await expect(profileTab.locator('[data-stargift-grid-item="GoldenStar-10"] .stargifts-item-pin')).toBeVisible();

  await profileTab.locator('[data-stargift-grid-item="GoldenStar-10"]').click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Wear'}).click();
  const wearPopup = page.getByTestId('star-gift-wear-popup-content');
  await expect(wearPopup).toBeVisible();
  await assertNoObjectLeak(wearPopup);
  await page.getByTestId('star-gift-wear-confirm').click();
  await expect(wearPopup).toHaveCount(0);
  expect(telegram.requestsOf('account.updateEmojiStatus').length).toBe(1);

  // Auction bid and Upgrade on Heart Locket (regular gift), then inspect Value.
  await profileTab.locator('[data-stargift-grid-item="1002"]').click();
  const infoPopup = page.getByTestId('star-gift-info-popup-content');
  await expect(infoPopup).toBeVisible();
  await assertNoObjectLeak(infoPopup);

  await infoPopup.locator('button', {hasText: /auction/i}).click();
  const auctionPopup = page.getByTestId('star-gift-auction-popup-content');
  await expect(auctionPopup).toBeVisible();
  await assertNoObjectLeak(auctionPopup);
  await auctionPopup.locator('input[type="number"]').fill('120');
  await auctionPopup.locator('button', {hasText: 'Place bid'}).click();
  await expect.poll(() => pw.ledger(alice.id).starsBalance).toBe(380);
  await auctionPopup.locator('button[aria-label="Close"]').click();
  await expect(auctionPopup).toHaveCount(0);

  await infoPopup.locator('button', {hasText: /upgrade/i}).click();
  const upgradePopup = page.getByTestId('star-gift-upgrade-popup-content');
  await expect(upgradePopup).toBeVisible();
  await assertNoObjectLeak(upgradePopup);
  await upgradePopup.getByTestId('star-gift-upgrade-confirm').click();
  await expect(upgradePopup).toHaveCount(0);
  await infoPopup.locator('button[aria-label="Close"]').click();
  await expect(infoPopup).toHaveCount(0);
  expect(pw.ledger(alice.id).starsBalance).toBe(355);

  // Value & Craft on GoldenStar-10.
  await profileTab.locator('[data-stargift-grid-item="GoldenStar-10"]').click();
  await expect(infoPopup).toBeVisible();
  await infoPopup.locator('button', {hasText: 'Value'}).click();
  const valuePopup = page.getByTestId('star-gift-value-popup-content');
  await expect(valuePopup).toBeVisible();
  await assertNoObjectLeak(valuePopup);
  await valuePopup.locator('button[aria-label="Close"]').click();
  await expect(valuePopup).toHaveCount(0);

  await infoPopup.locator('button', {hasText: /craft/i}).click();
  const craftPopup = page.getByTestId('star-gift-craft-popup-content');
  await expect(craftPopup).toBeVisible();
  await assertNoObjectLeak(craftPopup);
  await craftPopup.locator('.craft-item').first().click();
  await craftPopup.locator('button', {hasText: 'Craft gift'}).click();
  await expect(craftPopup).toHaveCount(0);
  await infoPopup.locator('button[aria-label="Close"]').click();
  await expect(infoPopup).toHaveCount(0);

  // 3) Paid personal gift transfer (bf82b6cfd): RubyStar-14 (25 Stars) -> Bob; Alice's list refreshes automatically.
  await profileTab.locator('[data-stargift-grid-item="RubyStar-14"]').click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Transfer'}).click();
  await page.locator('[data-testid="pick-user-popup"] [role="option"]', {hasText: 'Bob'}).click();
  await expect(transferModal).toBeVisible();
  await expect(transferModal).toContainText('25');
  await page.getByTestId('transfer-gift-confirm').click();
  await expect(transferModal).toHaveCount(0);
  await expect(profileTab.locator('[data-stargift-grid-item="RubyStar-14"]')).toHaveCount(0);
  expect(pw.ledger(alice.id).starsBalance).toBe(330);

  // 4) Paid channel gift transfer (bf82b6cfd): ChannelStar-20 (30 Stars) -> Bob; Channel's list refreshes automatically.
  await closeRightSidebar(page);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Creators'}).click();
  await openGiftsTab(page, 'Creators');
  const channelProfileTab = page.locator('#column-right .sidebar-slider-item.tabs-tab.active [data-testid="stargifts-profile-tab"]');
  await expect(channelProfileTab.locator('[data-stargift-grid-item="ChannelStar-20"]')).toBeVisible();
  await channelProfileTab.locator('[data-stargift-grid-item="ChannelStar-20"]').click({button: 'right'});
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Transfer'}).click();
  await page.locator('[data-testid="pick-user-popup"] [role="option"]', {hasText: 'Bob'}).click();
  await expect(transferModal).toBeVisible();
  await expect(transferModal).toContainText('30');
  await page.getByTestId('transfer-gift-confirm').click();
  await expect(transferModal).toHaveCount(0);
  await expect(channelProfileTab.locator('[data-stargift-grid-item="ChannelStar-20"]')).toHaveCount(0);
  expect(pw.ledger(alice.id).starsBalance).toBe(300);

  // 5) Open Bob's profile Gifts tab and confirm both transferred gifts arrived.
  await closeRightSidebar(page);
  await page.locator('#column-left .chatlist-chat', {hasText: 'Bob'}).click();
  await openGiftsTab(page, 'Bob');
  const bobProfileTab = page.locator('#column-right .sidebar-slider-item.tabs-tab.active [data-testid="stargifts-profile-tab"]');
  await expect(bobProfileTab.locator('[data-stargift-grid-item="RubyStar-14"]')).toBeVisible();
  await expect(bobProfileTab.locator('[data-stargift-grid-item="ChannelStar-20"]')).toBeVisible();
});
