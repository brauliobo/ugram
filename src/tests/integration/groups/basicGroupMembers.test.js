import {
  aliceWithContacts,
  clickRowMenuAction,
  closeSidebarTab,
  openDialog,
  openProfile,
  pickMembers
} from './setup';

it('adds and removes basic group members and updates participant versions', async() => {
  const {server, user, carol, grace, club} =
    await aliceWithContacts((world, {alice, bob, carol}) => {
      const grace = world.addUser({firstName: 'Grace', phone: '15550100007'});
      world.addContact(alice, grace);
      world.addContact(grace, alice);
      const club = world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});
      return {grace, club};
    });

  await openDialog(user, 'Book club');
  await openProfile(user);
  await user.click('[data-testid="peer-profile-members"]');
  await user.see('[data-testid="chat-members-tab"][data-ready="true"]');

  // Add Grace (succeeds with fwd_limit: 100)
  await user.click('[data-testid="chat-members-add"]');
  await pickMembers(user, 'Grace');
  await user.click('.popup-add-members button', 'Add');
  await user.gone('.popup-add-members');
  const addGraceReq = await server.request('messages.addChatUser', (params) => params.user_id.user_id === grace.id);
  expect(addGraceReq.params.fwd_limit).toBe(100);
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Grace');
  expect(club.version).toBe(2);

  // Remove Carol from basic group
  await clickRowMenuAction(server, user, '[data-testid="chat-members-tab"]', 'Carol', 'Remove from group');
  const delReq = await server.request('messages.deleteChatUser', (params) => params.user_id.user_id === carol.id);
  expect(delReq.params.chat_id).toBe(club.id);
  await user.gone('[data-testid="chat-members-tab"] .peer-selector-row', 'Carol');
  expect(club.version).toBe(3);
  await closeSidebarTab(user, '[data-testid="chat-members-tab"]');
  await user.gone('body.is-right-column-shown');
});
