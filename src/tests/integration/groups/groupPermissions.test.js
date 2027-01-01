import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';

it('edits default permissions with dependencies, slowmode, boosters, paid stars and switches chats safely', async() => {
  const {server, user, hall} =
    await aliceWithContacts((world, {alice, bob}) => {
      const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
      return {hall};
    });

  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-permissions"]');
  await user.see('[data-testid="group-permissions-tab"][data-ready="true"]');

  // Dependent toggles: unchecking sendText unchecks embedLinks; checking embedLinks re-checks sendText
  const sendPlain = await user.see('[data-testid="group-permissions-field-sendText"] input');
  const embedLinks = await user.see('[data-testid="group-permissions-field-embedLinks"] input');
  expect(sendPlain.checked).toBe(true);
  expect(embedLinks.checked).toBe(true);

  await user.click('[data-testid="group-permissions-field-sendText"] input');
  expect(sendPlain.checked).toBe(false);
  expect(embedLinks.checked).toBe(false);

  await user.click('[data-testid="group-permissions-field-embedLinks"] input');
  expect(sendPlain.checked).toBe(true);
  expect(embedLinks.checked).toBe(true);

  // Parent sendMedia toggles child media rights
  const sendPhotos = await user.see('[data-testid="group-permissions-field-sendPhotos"] input');
  await user.click('[data-testid="group-permissions-field-sendMedia"]');
  expect(sendPhotos.checked).toBe(false);

  // Slow mode enables boosters selector
  const slowModeInput = await user.see('[data-testid="group-permissions-slowmode-input"]');
  slowModeInput.value = '1';
  slowModeInput.dispatchEvent(new Event('input', {bubbles: true}));
  await user.see('[data-testid="group-permissions-boosters"]');
  await user.click('[data-testid="group-permissions-boosters-toggle"]');
  const boosterRange = await user.see('[data-testid="group-permissions-booster-range"]');
  boosterRange.value = '1';
  boosterRange.dispatchEvent(new Event('input', {bubbles: true}));

  // Paid messages price
  await user.click('[data-testid="group-permissions-paid-toggle"]');
  const paidRange = await user.see('[data-testid="group-permissions-paid-range"]');
  paidRange.value = '5';
  paidRange.dispatchEvent(new Event('input', {bubbles: true}));

  // Save all changes
  await user.click('[data-testid="group-permissions-save"]');
  await user.gone('[data-testid="group-permissions-tab"]');

  const defaultRightsReq = await server.request(
    'messages.editChatDefaultBannedRights',
    (params) => params.peer.channel_id === hall.id
  );
  expect(defaultRightsReq.params.banned_rights.pFlags.send_photos).toBe(true);
  const slowModeReq = await server.request('channels.toggleSlowMode', (params) => params.channel.channel_id === hall.id);
  expect(slowModeReq.params.seconds).toBe(5);
  const boostersReq = await server.request(
    'channels.setBoostsToUnblockRestrictions',
    (params) => params.channel.channel_id === hall.id
  );
  expect(boostersReq.params.boosts).toBe(2);
  const paidReq = await server.request(
    'channels.updatePaidMessagesPrice',
    (params) => params.channel.channel_id === hall.id
  );
  expect(paidReq.params.send_paid_messages_stars).toBeGreaterThan(0);

  // Immediately switch chats after paid-messages update to verify setStarsAmount handles chat switching cleanly
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
  await openDialog(user, 'Bob');
  await user.see('.chat.active .chat-info .peer-title', 'Bob');
});
