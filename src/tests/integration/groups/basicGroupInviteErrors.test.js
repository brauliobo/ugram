import {
  aliceWithContacts,
  closeSidebarTab,
  openDialog,
  openProfile,
  pickMembers
} from './setup';
import {rights} from '../../telegramApi/world/groups';

it('handles basic group member search and invite errors with forward limit', async() => {
  const {server, user, eve} =
    await aliceWithContacts((world, {alice, bob, carol}) => {
      const eve = world.addUser({firstName: 'Eve', phone: '15550100005'});
      eve.notMutualContact = true;
      const frank = world.addUser({firstName: 'Frank', phone: '15550100006'});
      frank.privacyRestricted = true;
      [eve, frank].forEach((contact) => {
        world.addContact(alice, contact);
        world.addContact(contact, alice);
      });

      const club = world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});
      club.roles = new Map([
        [bob.id, {inviterId: alice.id, date: world.now, adminRights: rights('chatAdminRights', ['delete_messages']), rank: 'Mod'}],
        [carol.id, {inviterId: alice.id, date: world.now}]
      ]);

      return {eve, frank};
    });

  await openDialog(user, 'Book club');
  await user.see('.chat.active .chat-info', '3 members');
  await openProfile(user);
  await user.click('[data-testid="peer-profile-members"]');
  await user.see('[data-testid="chat-members-tab"][data-ready="true"]');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Alice');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Bob');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Mod');

  await user.type('[data-testid="chat-members-tab"] [data-testid="peer-selector-search"]', 'Bob');
  await user.gone('[data-testid="chat-members-tab"] .peer-selector-row', 'Carol');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Bob');
  await user.type('[data-testid="chat-members-tab"] [data-testid="peer-selector-search"]', '');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Carol');

  // Add Eve (USER_NOT_MUTUAL_CONTACT -> missing invitee link popup) with history unchecked (fwd_limit: 0)
  await user.click('[data-testid="chat-members-add"]');
  await pickMembers(user, 'Eve');
  await user.click('.popup-add-members .checkbox-field');
  await user.click('.popup-add-members button', 'Add');
  await user.gone('.popup-add-members');
  const addEveReq = await server.request('messages.addChatUser', (params) => params.user_id.user_id === eve.id);
  expect(addEveReq.params.fwd_limit).toBe(0);
  await user.see('.popup .popup-add-members-subtitle', 'Eve');
  await user.click('.popup .chatlist-chat', 'Eve');
  await user.click('.popup .popup-footer button', 'Skip');
  await user.gone('.popup');

  // Add Frank (USER_PRIVACY_RESTRICTED -> error toast)
  await user.click('[data-testid="chat-members-add"]');
  await pickMembers(user, 'Frank');
  await user.click('.popup-add-members button', 'Add');
  await user.gone('.popup-add-members');
  await user.see('.toast', 'privacy settings');
  await user.click('body');
  await user.gone('.toast');
  await closeSidebarTab(user, '[data-testid="add-members-tab"]');
  await closeSidebarTab(user, '[data-testid="chat-members-tab"]');
  await user.gone('body.is-right-column-shown');
});
