import {expect, test} from '../telegram';
import {setDialogFilter} from '../../../src/tests/telegramApi/world/chatlist';
import {addTopic} from '../../../src/tests/telegramApi/world/topics';

const peerUser = (user) => ({_: 'peerUser', user_id: user.id});

test('forwards and shares to multiple chats and forum topics with search, folders, options, and error handling', async({page, telegram, boot}) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = telegram.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const elena = telegram.world.addUser({firstName: 'Elena', username: 'elena_pub', phone: '15550100004'});
  const dan = telegram.world.addUser({firstName: 'Dan', username: 'dan_global', phone: '15550100005'});
  telegram.world.addContact(alice, bob);
  telegram.world.addContact(alice, carol);
  telegram.world.addContact(alice, elena);

  telegram.world.send(bob.id, peerUser(alice), {text: 'Bob chat anchor'});
  telegram.world.send(carol.id, peerUser(alice), {text: 'Carol chat anchor'});

  const forum = telegram.world.addSupergroup({title: 'Design Forum', creator: alice, members: [bob], forum: true});
  const releasesTopic = addTopic(telegram.world, forum, {title: 'Releases', creator: alice});

  const pubChannel = telegram.world.addChannel({title: 'Public Updates', creator: alice, username: 'pub_updates'});
  telegram.world.send(alice.id, pubChannel.peer, {text: 'Release announcement'});
  telegram.world.files.media.sendPhoto(alice.id, pubChannel.peer, {caption: 'Release photo caption'});

  const lockedChannel = telegram.world.addChannel({title: 'Locked Channel', creator: alice, noforwards: true});
  telegram.world.send(alice.id, lockedChannel.peer, {text: 'Protected secret post'});

  // Alice is a plain subscriber (not admin) so she cannot post into Read Only News.
  const readOnly = telegram.world.addChannel({title: 'Read Only News', creator: bob, members: [alice]});
  telegram.world.send(bob.id, readOnly.peer, {text: 'Read only post'});

  setDialogFilter(telegram.world, alice.id, 2, {
    title: 'Work',
    include_peers: [peerUser(carol)]
  }, {notify: false});

  await boot([alice]);

  // 1. Protected chat hides forward affordances and rejects forwarding on server.
  await page.locator('.chatlist-chat', {hasText: 'Locked Channel'}).click();
  page.setDefaultTimeout(12_000);
  const protectedBubble = page.locator('.chat.active .bubble', {hasText: 'Protected secret post'});
  await expect(protectedBubble).toBeVisible();
  await expect(protectedBubble.locator('.bubble-beside-button.forward')).toHaveCount(0);
  await protectedBubble.locator('.translatable-message').click({button: 'right'});
  await expect(page.locator('#bubble-contextmenu.btn-menu.active')).toBeVisible();
  await expect(page.locator('#bubble-contextmenu .btn-menu-item', {hasText: 'Forward'})).toHaveCount(0);
  await page.mouse.click(10, 10);
  await expect(page.locator('#bubble-contextmenu.btn-menu.active')).toHaveCount(0);

  // 2. Public channel context menu Copy Message Link calls channels.exportMessageLink.
  await page.locator('.chatlist-chat', {hasText: 'Public Updates'}).click();
  const postBubble = page.locator('.chat.active .bubble', {hasText: 'Release announcement'});
  const photoBubble = page.locator('.chat.active .bubble', {hasText: 'Release photo caption'});
  await expect(postBubble).toBeVisible();
  await expect(photoBubble).toBeVisible();

  await postBubble.locator('.translatable-message').click({button: 'right'});
  await page.locator('#bubble-contextmenu .btn-menu-item', {hasText: 'Copy Message Link'}).click();
  await expect.poll(() => telegram.requestsOf('channels.exportMessageLink').length, {timeout: 10_000}).toBeGreaterThanOrEqual(1);
  await expect(page.locator('.toast')).toContainText(/copied/i);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('https://t.me/pub_updates/');
  await expect(page.locator('.toast')).toHaveCount(0);

  // 3. Forward modal offers Copy Share Link before selecting recipients.
  await photoBubble.locator('.bubble-beside-button').first().click();
  const modal = page.getByTestId('forward-share-popup');
  await expect(modal).toBeVisible();
  await modal.getByTestId('forward-share-copy-link').click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.toast')).toHaveCount(0);

  // 4. Forward both posts via multi-select, forum topics search, contacts.search, Escape, Hide sender + comment, explicit Send.
  await postBubble.locator('.translatable-message').click({button: 'right'});
  await page.locator('#bubble-contextmenu.btn-menu.active .btn-menu-item', {hasText: 'Select'}).click();
  await photoBubble.locator('label.checkbox-field').click();
  await expect(page.locator('.chat.active .selection-container-count')).toContainText('2 messages');
  await page.locator('.chat.active .selection-container-forward').click();
  await expect(modal).toBeVisible();

  // Read-only channel without send permission must be filtered out of the picker.
  await expect(modal.getByTestId(`forward-recipient-${-readOnly.id}`)).toHaveCount(0);

  // Drill into Design Forum topics, filter, pick Releases, and verify explicit Send waits for button click.
  await modal.getByTestId(`forward-recipient-${-forum.id}`).click();
  const topicList = modal.getByTestId('forward-topic-list');
  await expect(topicList).toBeVisible();
  await expect(topicList.getByRole('option', {name: 'General'})).toBeVisible({timeout: 12_000});
  await expect(topicList.getByRole('option', {name: 'Releases'})).toBeVisible({timeout: 12_000});
  await modal.getByTestId('forward-topic-search').fill('rele');
  await expect(topicList.getByTestId('forward-topic-search-recent-separator')).toBeVisible({timeout: 12_000});
  await expect(topicList.getByRole('option', {name: 'Releases'})).toBeVisible({timeout: 12_000});
  await topicList.getByRole('option', {name: 'Releases'}).click();

  await expect(topicList).toHaveCount(0, {timeout: 12_000});
  const forumCard = modal.getByTestId(`forward-recipient-${-forum.id}`);
  await expect(forumCard).toHaveAttribute('aria-selected', 'true', {timeout: 12_000});
  await expect(forumCard.getByTestId('forward-recipient-selected-topic')).toHaveText('Releases', {timeout: 12_000});
  expect(telegram.requestsOf('messages.forwardMessages')).toHaveLength(0);

  // Keyboard selection for Carol, plus contacts.search for non-dialog user Elena, then Escape clears search without closing modal.
  const carolCard = modal.getByTestId(`forward-recipient-${carol.id}`);
  await carolCard.focus();
  await page.keyboard.press('Enter');
  await expect(carolCard).toHaveAttribute('aria-selected', 'true');
  await expect(modal.getByTestId('forward-send-count')).toHaveText('2');

  const searchInput = modal.getByTestId('forward-share-search');
  await searchInput.fill('dan');
  await expect.poll(() => telegram.requestsOf('contacts.search').some((r) => r.params.q === 'dan'), {timeout: 10_000}).toBe(true);
  await expect(modal.getByTestId(`forward-recipient-${dan.id}`)).toHaveCount(0);

  await searchInput.fill('elena');
  const elenaCard = modal.getByTestId(`forward-recipient-${elena.id}`);
  await expect(elenaCard).toBeVisible({timeout: 12_000});
  await elenaCard.click();
  await expect(elenaCard).toHaveAttribute('aria-selected', 'true');
  await modal.getByRole('button', {name: 'Clear'}).click();
  await expect(searchInput).toHaveValue('', {timeout: 10_000});
  await expect(modal).toBeVisible({timeout: 10_000});
  await expect(modal.getByTestId('forward-send-count')).toHaveText('3', {timeout: 10_000});

  // Toggle Hide sender ON and write an accompanying comment.
  const hideSenderPill = modal.getByTestId('forward-option-hide-sender');
  await expect(hideSenderPill).toHaveAttribute('aria-pressed', 'false');
  await hideSenderPill.click();
  await expect(hideSenderPill).toHaveAttribute('aria-pressed', 'true');

  const commentInput = modal.locator('.simple-message-input-input').first();
  await commentInput.fill('Check these updates');
  await modal.getByRole('button', {name: 'Send', exact: true}).click();
  await expect(modal).toHaveCount(0);

  await expect.poll(() => telegram.requestsOf('messages.forwardMessages').length, {timeout: 10_000}).toBe(3);
  await expect.poll(() => telegram.requestsOf('messages.sendMessage').length, {timeout: 10_000}).toBe(3);
  for(const req of telegram.requestsOf('messages.forwardMessages')) {
    expect(req.params.pFlags?.drop_author).toBe(true);
    expect(req.params.id).toHaveLength(2);
  }
  expect(telegram.requestsOf('messages.sendMessage').every((r) => r.params.message === 'Check these updates')).toBe(true);

  // Verify Carol received both forwarded messages (author hidden) + comment.
  await page.locator('.chatlist-chat', {hasText: 'Carol'}).click();
  await expect(page.locator('.chat.active .bubble', {hasText: 'Release announcement'})).toBeVisible({timeout: 12_000});
  await expect(page.locator('.chat.active .bubble', {hasText: 'Release photo caption'})).toBeVisible({timeout: 12_000});
  await expect(page.locator('.chat.active .bubble', {hasText: 'Check these updates'})).toBeVisible({timeout: 12_000});
  await expect(page.locator('.chat.active .bubble .forwarded-header-source')).toHaveCount(0, {timeout: 12_000});

  // Verify Design Forum Releases topic received them via top_msg_id.
  expect(telegram.world.history(alice.id, forum.peer).some((m) => m.topicId === releasesTopic.id && m.message === 'Release announcement')).toBe(true);
  expect(telegram.world.history(alice.id, forum.peer).some((m) => m.topicId === releasesTopic.id && m.message === 'Check these updates')).toBe(true);

  // 5. Recent recipient set chip + remembered Hide sender choice + error handling (CHAT_WRITE_FORBIDDEN, CHAT_FORWARDS_RESTRICTED).
  await page.locator('.chatlist-chat', {hasText: 'Public Updates'}).click();
  await postBubble.locator('.translatable-message').click({button: 'right'});
  await page.locator('#bubble-contextmenu.btn-menu.active .btn-menu-item', {hasText: 'Forward'}).click();
  await expect(modal).toBeVisible();

  const recentLists = modal.getByTestId('forward-recent-lists');
  await expect(recentLists).toBeVisible();
  const listChip = recentLists.locator('.popup-forward-recent-list-chip').first();
  await listChip.locator('.popup-forward-recent-list-select').click();
  await expect(modal.getByTestId('forward-send-count')).toHaveText('3');
  // Remembered hide-sender preference restores automatically for previously forwarded targets.
  await expect(modal.getByTestId('forward-option-hide-sender')).toHaveAttribute('aria-pressed', 'true');

  // Remove recent recipient set chip.
  await listChip.locator('[data-testid^="forward-recent-list-remove-"]').click();
  await expect(modal.getByTestId('forward-recent-lists')).toHaveCount(0);

  // Deselect recent chip targets and select unseen target Bob (Hide sender resets to false).
  await modal.getByTestId(`forward-recipient-${carol.id}`).click();
  await modal.getByTestId(`forward-recipient-${-forum.id}`).click();
  await expect(modal.getByTestId('forward-topic-list')).toBeVisible({timeout: 10_000});
  await modal.getByTestId('forward-topic-list').getByRole('option', {name: 'Releases'}).click();
  await expect(modal.getByTestId('forward-topic-list')).toHaveCount(0, {timeout: 10_000});
  await modal.getByTestId(`forward-recipient-${elena.id}`).click();
  await modal.getByTestId(`forward-recipient-${bob.id}`).click();
  await expect(modal.getByTestId('forward-option-hide-sender')).toHaveAttribute('aria-pressed', 'false');

  // Server refuses forward (CHAT_WRITE_FORBIDDEN), then succeeds cleanly on retry with author visible.
  telegram.failNext('messages.forwardMessages', 'CHAT_WRITE_FORBIDDEN');
  await modal.getByRole('button', {name: 'Send', exact: true}).click();
  await expect(modal).toHaveCount(0, {timeout: 10_000});
  await expect.poll(() => telegram.requestsOf('messages.forwardMessages').some((r) => r.error?.type === 'CHAT_WRITE_FORBIDDEN'), {timeout: 10_000}).toBe(true);

  await expect(page.locator('.toast')).toHaveCount(0);
  await page.locator('.chatlist-chat', {hasText: 'Public Updates'}).click();
  await postBubble.locator('.translatable-message').click({button: 'right'});
  await page.locator('#bubble-contextmenu.btn-menu.active .btn-menu-item', {hasText: 'Forward'}).click();
  await expect(modal).toBeVisible();
  await modal.getByTestId(`forward-recipient-${bob.id}`).click();
  await modal.getByRole('button', {name: 'Send', exact: true}).click();
  await expect(modal).toHaveCount(0);

  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(page.locator('.chat.active .bubble.is-error', {hasText: 'Release announcement'})).toHaveCount(1);
  const fwdInBob = page.locator('.chat.active .bubble.is-sent', {hasText: 'Release announcement'});
  await expect(fwdInBob).toBeVisible();
  await expect(fwdInBob).toContainText('Public Updates');

  // Verify CHAT_FORWARDS_RESTRICTED error is also rejected properly by mock server if requested directly.
  telegram.failNext('messages.forwardMessages', 'CHAT_FORWARDS_RESTRICTED');
  await page.locator('.chatlist-chat', {hasText: 'Public Updates'}).click();
  await postBubble.locator('.translatable-message').click({button: 'right'});
  await page.locator('#bubble-contextmenu.btn-menu.active .btn-menu-item', {hasText: 'Forward'}).click();
  await expect(modal).toBeVisible();
  await modal.getByTestId(`forward-recipient-${bob.id}`).click();
  await modal.getByRole('button', {name: 'Send', exact: true}).click();
  await expect.poll(() => telegram.requestsOf('messages.forwardMessages').some((r) => r.error?.type === 'CHAT_FORWARDS_RESTRICTED'), {timeout: 10_000}).toBe(true);

  // 6. Folder tabs inside PickUserPopup ("Reply in Another Chat") filter recipients by dialog folder.
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  const bobMsg = page.locator('.chat.active .bubble', {hasText: 'Bob chat anchor'});
  await bobMsg.locator('.translatable-message').click({button: 'right'});
  await page.locator('#bubble-contextmenu.btn-menu.active .btn-menu-item', {hasText: 'Reply'}).click();
  const replyWrapper = page.locator('.chat.active .reply-wrapper');
  await expect(replyWrapper).toBeVisible();
  await replyWrapper.hover();
  await page.locator('.reply-line-menu .btn-menu-item', {hasText: 'Reply in Another Chat'}).click();

  const replyPicker = page.locator('.popup-forward.active');
  await expect(replyPicker).toBeVisible();
  const folderTabs = replyPicker.getByTestId('forward-share-folder-filters');
  await expect(folderTabs).toBeVisible();
  const workTab = folderTabs.getByRole('tab', {name: 'Work'});
  await expect(workTab).toBeVisible();
  await workTab.click();
  await expect(workTab).toHaveAttribute('aria-selected', 'true');
  await expect(replyPicker.locator('.row', {hasText: 'Bob'})).toHaveCount(0, {timeout: 10_000});
  await expect(replyPicker.locator('.row', {hasText: 'Carol'})).toBeVisible({timeout: 10_000});
  await replyPicker.locator('.row', {hasText: 'Carol'}).click();
  await expect(replyPicker).toHaveCount(0, {timeout: 10_000});

  await expect(page.locator('.chat.active .topbar .peer-title')).toHaveText('Carol', {timeout: 12_000});
  await expect(page.locator('.chat.active .reply-wrapper')).toContainText('Bob chat anchor', {timeout: 12_000});
});
