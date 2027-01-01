import {expect, test} from '../telegram';

test.use({
  launchOptions: {
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
  }
});

test('opens user profile from a message: message, add contact, share, block/unblock, call, and deleted account', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({
    firstName: 'Bob',
    lastName: 'Stone',
    username: 'bob_stone',
    phone: '15550100002',
    about: 'Builds fast web clients.',
    birthday: {_: 'birthday', pFlags: {}, day: 14, month: 4, year: 1992},
    peerSettings: {
      _: 'peerSettings',
      pFlags: {report_spam: true, add_contact: true, block_contact: true},
      phone_country: 'US',
      registration_month: '02.2024'
    }
  });
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003', callsPrivate: true, about: 'Text only.'});
  const ghost = world.addUser({deleted: true, firstName: 'Ghost'});
  world.addContact(alice, carol);

  const club = world.addGroup({title: 'Design club', creator: alice, members: [bob, carol, ghost]});
  const shared = world.addGroup({title: 'Weekend hikers', creator: bob, members: [alice, bob]});
  world.send(bob.id, club.peer, {
    text: 'Check out @bob_stone profile work',
    entities: [{_: 'messageEntityMention', offset: 10, length: 10}]
  });
  world.send(ghost.id, club.peer, {text: 'Before I left'});
  world.send(carol.id, {_: 'peerUser', user_id: alice.id}, {text: 'Ping me anytime'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Not a contact yet'});

  await boot([alice]);

  // Open Design club and open Bob's profile by clicking his message sender avatar
  await page.locator('#column-left .chatlist-chat', {hasText: 'Design club'}).click();
  const bobGroup = page.locator('.chat.active .bubbles-group', {hasText: 'Check out @bob_stone profile work'});
  await expect(bobGroup).toBeVisible();
  const bobAvatar = bobGroup.locator('.bubbles-group-avatar');
  await expect(bobAvatar).toHaveAttribute('role', 'button');
  await bobAvatar.focus();
  await page.keyboard.press('Enter');

  const modal = page.getByTestId('peer-profile-modal');
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('Bob Stone');
  await expect(modal).toContainText('@bob_stone');
  await expect(modal).toContainText('Builds fast web clients.');
  await expect(modal).toContainText('2 groups in common');

  // Common groups opens shared groups and hits messages.getCommonChats
  await modal.getByTestId('peer-profile-common-groups').click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('#column-right .shared-media-container.active')).toContainText(shared.title);
  expect(telegram.requestsOf('messages.getCommonChats').length).toBeGreaterThan(0);
  await page.locator('.chat.active').getByRole('button', {name: 'Toggle info sidebar'}).click();
  await expect(page.locator('body')).not.toHaveClass(/is-right-column-shown/);

  // Reopen Bob's profile via sender avatar -> More menu for non-contact shows AddContact & BlockUser, not Edit/Share
  await bobAvatar.click();
  await expect(modal).toBeVisible();
  await modal.locator('[data-profile-action="more"]').click();
  const moreMenu = modal.locator('.profile-more-menu');
  await expect(moreMenu).toContainText('Add to contacts');
  await expect(moreMenu).toContainText('Block user');
  await expect(moreMenu).not.toContainText('Edit');
  await expect(moreMenu).not.toContainText('Share contact');

  // Add Bob to contacts
  await moreMenu.getByText('Add to contacts').click();
  const editModal = page.getByTestId('edit-contact-modal');
  await expect(editModal).toBeVisible();
  await editModal.getByTestId('edit-contact-first-name').fill('Bobby');
  await editModal.getByTestId('edit-contact-save').click();
  await expect(editModal).toHaveCount(0);
  await expect.poll(() => telegram.requestsOf('contacts.addContact').length).toBeGreaterThan(0);

  // Reopen Bob's profile -> Message action switches to Bob's private chat & shows contact phone + Edit + Share
  await bobAvatar.click();
  await expect(modal).toContainText('Bobby Stone');
  await expect(modal).toContainText('+1 555 010 0002');
  await modal.locator('[data-profile-action="message"]').click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.chat.active .top .user-title')).toContainText('Bobby Stone');
  await expect(page.locator('.chat.active .bubble', {hasText: 'Not a contact yet'})).toBeVisible();
  await expect(page.locator('.chat.active')).toContainText('United States');
  await expect(page.locator('.chat.active')).toContainText('Not an official account');

  // Open profile from topbar -> Share contact to Carol
  const topbarInfo = page.locator('.chat.active .chat-info-button');
  await expect(topbarInfo).toBeVisible();
  await topbarInfo.click();
  await expect(modal).toBeVisible();
  await modal.locator('[data-profile-action="more"]').click();
  await expect(moreMenu).toContainText('Share contact');
  await moreMenu.getByText('Share contact').click();
  const picker = page.locator('.popup-forward');
  await expect(picker).toBeVisible();
  const carolPick = picker.getByRole('button', {name: 'Carol'});
  await expect(carolPick).toBeVisible();
  await carolPick.click();
  const confirmSend = page.locator('.popup-peer button', {hasText: 'Send'});
  await expect(confirmSend).toBeVisible();
  await confirmSend.click();
  await expect.poll(() => telegram.requestsOf('messages.sendMedia').some(
    (r) => r.params.media?._ === 'inputMediaContact'
  )).toBe(true);
  await expect(page.locator('.chat.active .top .user-title')).toContainText('Carol');

  await topbarInfo.click();
  await expect(modal).toContainText('Text only.');
  await expect(modal.locator('[data-profile-action="call"]')).toHaveCount(0);
  await expect(modal.locator('[data-profile-action="share"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);

  // Open Bob via Design club again -> Block user, then Unblock
  await page.locator('#column-left .chatlist-chat', {hasText: 'Design club'}).click();
  await expect(page.locator('.chat.active .chat-info-button')).toContainText('Design club');
  await expect(bobAvatar).toBeVisible();
  await bobAvatar.click();
  await expect(modal).toBeVisible();
  const blockBtn = modal.getByRole('button', {name: 'Block user'});
  await expect(blockBtn).toBeVisible();
  await blockBtn.click();
  await expect.poll(() => telegram.requestsOf('contacts.block').length).toBeGreaterThan(0);
  const unblockBtn = modal.getByRole('button', {name: 'Unblock'});
  await expect(unblockBtn).toBeVisible();

  await unblockBtn.click();
  await expect.poll(() => telegram.requestsOf('contacts.unblock').length).toBeGreaterThan(0);
  await expect(blockBtn).toBeVisible();

  // Call Bob from profile
  await modal.locator('[data-profile-action="call"]').click();
  await expect(modal).toHaveCount(0);
  await expect.poll(() => telegram.requestsOf('phone.requestCall').length).toBeGreaterThan(0);
  const callPopup = page.getByTestId('private-call-popup');
  await expect(callPopup).toBeVisible();
  const endBtn = callPopup.locator('.call-button-container', {hasText: /End/i}).locator('button');
  await expect(endBtn).toBeVisible();
  await endBtn.click();
  await expect(callPopup).toHaveCount(0);

  // Open Bob's @username mention from the message -> resolves username and opens profile modal
  await page.locator('.chat.active .bubble a', {hasText: '@bob_stone'}).click();
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('Bobby Stone');
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);

  // Open a deleted account from a message -> shows Deleted Account cleanly without actions or errors
  const ghostGroup = page.locator('.chat.active .bubbles-group', {hasText: 'Before I left'});
  await expect(ghostGroup).toBeVisible();
  await ghostGroup.locator('.bubbles-group-avatar').click();
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('peer-profile-unavailable')).toBeVisible();
  await expect(modal).toContainText('Deleted Account');
  await expect(modal.locator('[data-profile-action="message"]')).toHaveCount(0);
  await expect(modal.locator('[data-profile-action="call"]')).toHaveCount(0);

  await page.setViewportSize({width: 390, height: 720});
  const cardBox = await modal.locator('.peer-profile-modal-card').boundingBox();
  expect(cardBox.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
});
