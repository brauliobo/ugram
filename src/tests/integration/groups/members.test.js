import {
  aliceWithContacts,
  closeSidebarTab,
  openDialog,
  openProfile,
  pickMembers,
  SHARED_MEDIA_TAB
} from './setup';

it('updates open channel subscriber count after adding members and sends invite links to missing invitees', async() => {
  const {server, user, dave} =
    await aliceWithContacts((world, {alice, dave}) => {
      dave.refusesInvites = {premiumWouldAllowInvite: true};
      world.addChannel({title: 'Daily news', creator: alice});
    });

  await openDialog(user, 'Daily news');
  await user.see('.chat.active .chat-info', '1 subscriber');
  await openProfile(user);
  await user.click('[data-testid="peer-profile-add-members"]');
  await pickMembers(user, 'Bob', 'Dave');
  await user.click('.popup-add-members button', 'Add');
  await user.gone('.popup-add-members');

  await user.see('.popup .popup-add-members-premium-subtitle', 'Dave');
  await user.click('.popup .popup-footer button', 'Send');
  await user.gone('.popup');
  const inviteLinkMsg = await server.request('messages.sendMessage', (params) => params.peer.user_id === dave.id);
  expect(inviteLinkMsg.params.message).toMatch(/^https:\/\/t\.me\/\+/);
  await user.see('.chat.active .chat-info', '2 subscribers');
  await user.see('.toast');
  await user.click('body');
  await user.gone('.toast');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
});
