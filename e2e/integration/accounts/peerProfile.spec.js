import {expect, test} from '../telegram';

test('opens group, channel, and bot profiles and browses media, filters, gifts, music, similar chats, and main tab', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({
    firstName: 'Bob',
    phone: '15550100002',
    savedMusicList: [world.files.media.audio({title: 'Bob Anthem', performer: 'Bob'})]
  });
  bob.savedGifts = [world.files.media.addPinnedGift(bob, {title: 'Rose'})];
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const altBot = world.addUser({firstName: 'Alpha Bot', username: 'alpha_bot', bot: true});
  const helperBot = world.addUser({
    firstName: 'HelperBot',
    username: 'helper_bot',
    bot: true,
    about: 'Automates tasks.',
    botRecommendations: [altBot]
  });
  helperBot.botInfo = {
    _: 'botInfo',
    pFlags: {},
    user_id: helperBot.id,
    privacy_policy_url: 'https://example.com/privacy',
    menu_button: {_: 'botMenuButton', text: 'Open App', url: 'https://example.com/app'}
  };

  const guild = world.addSupergroup({
    title: 'Design Guild',
    creator: alice,
    members: [bob, carol],
    about: 'Product design discussions.'
  });
  for(let i = 0; i < 6; ++i) {
    world.files.media.sendPhoto(bob, guild);
  }
  world.files.media.sendVideo(bob, guild);
  world.files.media.sendDocument(bob, guild, {fileName: 'Report.pdf', mimeType: 'application/pdf'});
  world.files.media.sendDocument(bob, guild, {fileName: 'Backup.zip', mimeType: 'application/zip'});
  world.files.media.sendAudio(bob, guild, {title: 'Midnight Track', performer: 'Alice'});
  world.send(bob.id, guild.peer, {
    text: 'https://example.com/roadmap',
    entities: [{_: 'messageEntityUrl', offset: 0, length: 27}]
  });

  const altChannel = world.addChannel({title: 'Tech Wire', creator: alice, username: 'tech_wire'});
  const newsChannel = world.addChannel({
    title: 'News Channel',
    creator: alice,
    usernames: [{active: true, username: 'news_nft'}],
    about: 'Breaking engineering news.',
    stargiftsAvailable: true,
    recommendations: [altChannel]
  });
  world.collectibles = new Map([['news_nft', {
    currency: 'USD',
    amount: '12000',
    purchase_date: world.now - 86400 * 30,
    crypto_currency: 'TON',
    crypto_amount: '2500000000',
    url: 'https://example.com/username/news_nft'
  }]]);
  newsChannel.savedGifts = [world.files.media.addPinnedGift(alice, {title: 'Rose'})];
  world.files.media.sendPhoto(alice, newsChannel);
  world.files.media.sendDocument(alice, newsChannel, {fileName: 'Issue1.pdf', mimeType: 'application/pdf'});

  const secretChannel = world.addChannel({
    title: 'Secret Feed',
    creator: carol,
    username: 'secret_feed'
  });
  (secretChannel.banned ??= new Map()).set(alice.id, {
    rights: {_: 'chatBannedRights', pFlags: {view_messages: true}, until_date: 0}
  });

  world.send(helperBot.id, {_: 'peerUser', user_id: alice.id}, {text: 'How can I help?'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Check out my track and @secret_feed', entities: [{_: 'messageEntityMention', offset: 23, length: 12}]});

  await boot([alice]);

  // 1. Group / Supergroup profile: header, counters, members, media & file type filters
  await page.locator('#column-left .chatlist-chat', {hasText: 'Design Guild'}).click();
  await page.locator('.chat.active .chat-info-button').click();
  const modal = page.getByTestId('peer-profile-modal');
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('Design Guild');
  await expect(modal).toContainText('3 members');
  await expect(modal).toContainText('Product design discussions.');
  await expect(modal).toContainText('6 photos');
  await expect(modal).toContainText('2 files');
  await expect(modal).toContainText('1 link');
  await expect(modal).toContainText('1 music file');

  // Browse Members from group profile
  await modal.getByTestId('peer-profile-members').click();
  await expect(modal).toHaveCount(0);
  const columnRight = page.locator('#column-right');
  await expect(columnRight).toContainText('Alice');
  await expect(columnRight).toContainText('Carol');
  await columnRight.locator('.sidebar-close-button').last().click();
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);

  // Reopen group profile -> open Shared Media Files directly
  await page.locator('.chat.active .chat-info-button').click();
  await expect(modal).toBeVisible();
  await modal.locator('[data-shared-media-row="files"]').click();
  await expect(modal).toHaveCount(0);
  const sidebarRight = page.locator('#column-right .shared-media-container.active');
  await expect(sidebarRight).toBeVisible();

  // Filter Files (PDF / Spreadsheets empty / All)
  await expect(sidebarRight).toContainText('Report.pdf');
  await expect(sidebarRight).toContainText('Backup.zip');
  await sidebarRight.locator('.search-super-files-filter-bar button', {hasText: 'PDF'}).click();
  await expect(sidebarRight.locator('.search-super-content-files')).toContainText('Report.pdf');
  await expect(sidebarRight.locator('.search-super-content-files .hide', {hasText: 'Backup.zip'})).toHaveCount(1);
  const spreadsheetsBtn = sidebarRight.locator('.search-super-files-filter-bar button[data-filter-id="spreadsheets"]');
  await expect(spreadsheetsBtn).toBeVisible();
  await spreadsheetsBtn.click();
  await expect(sidebarRight.locator('.search-super-filter-empty')).toBeVisible();
  await sidebarRight.locator('.search-super-files-filter-bar button[data-filter-id="all"]').click();
  await expect(sidebarRight.locator('.search-super-filter-empty')).toHaveCount(0);

  // Switch to Links & Music
  const linksTab = sidebarRight.locator('.menu-horizontal-div-item', {hasText: 'Links'});
  await expect(linksTab).toBeVisible();
  await linksTab.click();
  await expect(sidebarRight).toContainText('https://example.com/roadmap');
  const musicTab = sidebarRight.locator('.menu-horizontal-div-item', {hasText: 'Music'});
  await expect(musicTab).toBeVisible();
  await musicTab.click();
  await expect(sidebarRight).toContainText('Midnight Track');

  // Switch to Media tab and toggle Photos/Videos checkboxes (never allows both unchecked)
  const mediaTab = sidebarRight.locator('.menu-horizontal-div-item', {hasText: 'Media'});
  await expect(mediaTab).toBeVisible();
  await mediaTab.click();
  const menuBtn = sidebarRight.locator('.sidebar-header .btn-menu-toggle');
  await expect(menuBtn).toBeVisible();
  await menuBtn.click();
  const filterMenu = page.locator('.btn-menu.active');
  await expect(filterMenu).toBeVisible();
  const videos = filterMenu.locator('.btn-menu-item', {hasText: /Video/i});
  const photos = filterMenu.locator('.btn-menu-item', {hasText: /Photo/i});
  await videos.click();
  await expect.poll(() => telegram.requestsOf('messages.search').some(
    (r) => r.params.filter?._ === 'inputMessagesFilterPhotos'
  )).toBe(true);
  await expect(videos.locator('input')).not.toBeChecked();
  await photos.click();
  await expect(videos.locator('input')).toBeChecked();
  await expect(photos.locator('input')).not.toBeChecked();
  await page.keyboard.press('Escape');

  await page.locator('.chat.active').getByRole('button', {name: 'Toggle info sidebar'}).click();
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);

  // 2. Channel profile: collectible info popup, gifts, similar channels, and setting main profile tab
  await page.locator('#column-left .chatlist-chat', {hasText: 'News Channel'}).click();
  await expect(page.locator('.chat.active .chat-info-button')).toContainText('News Channel');
  await page.locator('.chat.active .chat-info-button').click();
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('News Channel');
  await expect(modal).toContainText('Breaking engineering news.');

  const collectibleRow = modal.locator('.profile-row', {hasText: '@news_nft'}).first();
  await expect(collectibleRow).toBeVisible();
  await collectibleRow.click();
  await expect.poll(() => telegram.requestsOf('fragment.getCollectibleInfo').length).toBeGreaterThan(0);
  const collectiblePopup = page.locator('.popup.active');
  await expect(collectiblePopup).toContainText('@news_nft');
  await expect(collectiblePopup).toContainText('$120.00');
  await expect(collectiblePopup).not.toContainText('[object DocumentFragment]');
  await collectiblePopup.locator('.popup-close').click();
  await expect(collectiblePopup).toHaveCount(0);

  // Open Shared Media on channel -> Gifts, Similar Channels & Set as Main Tab
  const photosRow = modal.locator('[data-shared-media-row="photos"]');
  await expect(photosRow).toBeVisible();
  await photosRow.click();
  await expect(modal).toHaveCount(0);
  await expect(sidebarRight).toBeVisible();
  const giftsTab = sidebarRight.locator('.menu-horizontal-div-item', {hasText: 'Gifts'});
  await expect(giftsTab).toBeVisible();
  await giftsTab.click();
  await expect.poll(() => telegram.requestsOf('payments.getSavedStarGifts').length).toBeGreaterThan(0);
  const similarTab = sidebarRight.locator('.menu-horizontal-div-item', {hasText: 'Similar Channels'});
  await expect(similarTab).toBeVisible();
  await similarTab.click();
  await expect(sidebarRight).toContainText('Tech Wire');
  expect(telegram.requestsOf('channels.getChannelRecommendations').length).toBeGreaterThan(0);

  const channelFilesTab = sidebarRight.locator('.menu-horizontal-div-item', {hasText: 'Files'});
  await expect(channelFilesTab).toBeVisible();
  await channelFilesTab.click({button: 'right'});
  const tabMenu = page.locator('.btn-menu.active');
  await expect(tabMenu).toContainText('Set as Main Tab');
  await tabMenu.locator('.btn-menu-item', {hasText: 'Set as Main Tab'}).click();
  await expect.poll(() => telegram.requestsOf('channels.setMainProfileTab').length).toBeGreaterThan(0);
  const orderToast = page.getByText('Tab order changed.');
  await expect(orderToast).toBeVisible();
  await expect(tabMenu).toHaveCount(0);
  await expect(sidebarRight.locator('.menu-horizontal-div-item').first()).toContainText('Files');
  await page.keyboard.press('Escape');
  await expect(orderToast).toHaveCount(0);

  await page.locator('.chat.active').getByRole('button', {name: 'Toggle info sidebar'}).click();
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);

  // 3. Bot profile: privacy policy, Open App, Report, and recommended bots
  await page.locator('#column-left .chatlist-chat', {hasText: 'HelperBot'}).click();
  await expect(page.locator('.chat.active .chat-info-button')).toContainText('HelperBot');
  await page.locator('.chat.active .chat-info-button').click();
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('HelperBot');
  await expect(modal).toContainText('Automates tasks.');
  await expect(modal).toContainText('Bot Privacy Policy');
  await expect(modal.getByTestId('peer-profile-recommended-bots')).toContainText('Alpha Bot');
  expect(telegram.requestsOf('bots.getBotRecommendations').length).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);

  // 4. User saved music and a forbidden channel
  await page.locator('#column-left .chatlist-chat', {has: page.locator('.user-title', {hasText: /^Bob$/})}).click();
  await expect(page.locator('.chat.active .chat-info-button')).toContainText('Bob');
  await page.locator('.chat.active .chat-info-button').click();
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('Bob — Bob Anthem');
  await expect(modal.getByTestId('peer-profile-pinned-gifts')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);

  await page.locator('.chat.active .bubble a', {hasText: '@secret_feed'}).click();
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('peer-profile-unavailable')).toBeVisible();
  expect(telegram.requestsOf('channels.getFullChannel').map(({params}) => params.channel.channel_id))
    .not.toContain(secretChannel.id);
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
});
