import {
  aliceWithContacts,
  clickRowMenuAction,
  closeSidebarTab,
  openDialog,
  openProfile
} from './setup';
import {rights} from '../../telegramApi/world/groups';

it('uses editChatAdmin to dismiss a legacy admin and migrates a basic group when promoting with rank', async() => {
  const {server, user, alice, bob, carol, club} =
    await aliceWithContacts((world, {alice, bob, carol}) => {
      const club = world.addGroup({title: 'Book club', creator: alice, members: [bob, carol]});
      club.roles = new Map([
        [bob.id, {
          inviterId: alice.id,
          date: world.now,
          adminRights: rights('chatAdminRights', ['change_info', 'delete_messages', 'ban_users', 'invite_users', 'pin_messages', 'manage_call'])
        }]
      ]);
      return {club};
    });

  await openDialog(user, 'Book club');
  await openProfile(user);
  await user.click('[data-testid="peer-profile-members"]');
  await user.see('[data-testid="chat-members-tab"][data-ready="true"]');

  // Dismiss Bob in basic group -> uses messages.editChatAdmin without migrating
  await clickRowMenuAction(server, user, '[data-testid="chat-members-tab"]', 'Bob', 'Edit admin rights');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.click('[data-testid="user-permissions-dismiss"]');
  await user.gone('[data-testid="user-permissions-tab"]');

  const legacyAdminReq = await server.request(
    'messages.editChatAdmin',
    (params) => params.chat_id === club.id && params.user_id.user_id === bob.id
  );
  expect(legacyAdminReq.params.is_admin).toBe(false);
  expect(server.requestsOf('messages.migrateChat')).toHaveLength(0);

  // Promote Carol with rank -> upgrades basic group via messages.migrateChat + channels.editAdmin
  await clickRowMenuAction(server, user, '[data-testid="chat-members-tab"]', 'Carol', 'Promote to admin');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.type('[data-testid="user-permissions-rank-input"]', 'Steward');
  await user.click('[data-testid="user-permissions-save"]');
  await user.gone('[data-testid="user-permissions-tab"]');

  await server.request('messages.migrateChat', (params) => params.chat_id === club.id);
  const migratedAdminReq = await server.request(
    'channels.editAdmin',
    (params) => params.user_id.user_id === carol.id
  );
  expect(migratedAdminReq.params.rank).toBe('Steward');
  await closeSidebarTab(user, '[data-testid="chat-members-tab"]');
  await user.gone('body.is-right-column-shown');
});
