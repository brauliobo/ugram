import {
  aliceWithContacts,
  clickRowMenuAction,
  closeSidebarTab,
  openDialog,
  openEditModal,
  openProfile,
  SHARED_MEDIA_TAB
} from './setup';
import {rights} from '../../telegramApi/world/groups';

it('pages, searches, hides, bans and unbans supergroup members and handles CHAT_ADMIN_REQUIRED', async() => {
  const {server, user, bob, carol, hall, secret} =
    await aliceWithContacts((world, {alice, bob, carol}) => {
      const extraMembers = Array.from({length: 52}, (_, i) =>
        world.addUser({firstName: `Zed${String(i + 1).padStart(2, '0')}`, phone: `15550200${String(i + 1).padStart(3, '0')}`})
      );
      const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob, carol, ...extraMembers]});
      hall.roles = new Map([
        [bob.id, {inviterId: alice.id, date: world.now, adminRights: rights('chatAdminRights', ['delete_messages', 'ban_users']), rank: 'Steward'}],
        [carol.id, {inviterId: alice.id, date: world.now}]
      ]);

      const secret = world.addSupergroup({title: 'Secret club', creator: bob, members: [alice, carol]});
      secret.participantsHidden = true;

      return {hall, secret};
    });

  // 1. Supergroup: paging, search, hide members, ban & removed-users unban
  await openDialog(user, 'Town hall');
  await openProfile(user);
  await user.click('[data-testid="peer-profile-members"]');
  await user.see('[data-testid="chat-members-tab"][data-ready="true"]');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Steward');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Zed01');

  // Scroll to load page 2 (offset: 50)
  const scroller = await user.see('[data-testid="chat-members-tab"] .peer-selector-scroll');
  scroller.dispatchEvent(new Event('scroll'));
  const pagedReq = await server.request(
    'channels.getParticipants',
    (params) => params.channel.channel_id === hall.id && params.offset >= 50
  );
  expect(pagedReq.params.offset).toBeGreaterThanOrEqual(50);
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Zed52');

  // Search via channels.getParticipants(channelParticipantsSearch)
  await user.type('[data-testid="chat-members-tab"] [data-testid="peer-selector-search"]', 'Carol');
  const searchReq = await server.request(
    'channels.getParticipants',
    (params) => params.channel.channel_id === hall.id && params.filter._ === 'channelParticipantsSearch' && params.filter.q === 'Carol'
  );
  expect(searchReq.params.filter.q).toBe('Carol');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Carol');
  await user.gone('[data-testid="chat-members-tab"] .peer-selector-row', 'Zed01');
  await user.type('[data-testid="chat-members-tab"] [data-testid="peer-selector-search"]', '');
  await user.see('[data-testid="chat-members-tab"] .peer-selector-row', 'Zed01');

  // Toggle Hide Members
  await user.click('[data-testid="chat-members-hide-members"]');
  const hideReq = await server.request('channels.toggleParticipantsHidden', (params) => params.channel.channel_id === hall.id);
  expect(hideReq.params.enabled).toBe(true);
  expect(hall.participantsHidden).toBe(true);

  // Ban Carol via channels.editBanned
  const ptsBeforeBan = hall.pts;
  await clickRowMenuAction(server, user, '[data-testid="chat-members-tab"]', 'Carol', 'Remove from group');
  const banReq = await server.request(
    'channels.editBanned',
    (params) => params.channel.channel_id === hall.id && params.participant.user_id === carol.id
  );
  expect(banReq.params.banned_rights.pFlags.view_messages).toBe(true);
  expect(hall.pts).toBeGreaterThan(ptsBeforeBan);
  await user.gone('[data-testid="chat-members-tab"] .peer-selector-row', 'Carol');
  await closeSidebarTab(user, '[data-testid="chat-members-tab"]');
  await user.gone('body.is-right-column-shown');

  // Open Removed Users -> see Carol -> ban Zed01 -> unban Carol
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-removed"]');
  await user.see('[data-testid="removed-users-tab"][data-ready="true"]');
  await user.see('.removed-users-container .chatlist-chat', 'Carol');

  await user.click('[data-testid="removed-users-add"]');
  await user.see('[data-testid="pick-user-popup"]');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Zed01');
  await user.gone('[data-testid="pick-user-popup"]');
  await user.see('.removed-users-container .chatlist-chat', 'Zed01');

  await user.contextMenu('.removed-users-container .chatlist-chat', 'Carol');
  await user.click('.btn-menu.active .btn-menu-item', 'Delete');
  const unbanReq = await server.request(
    'channels.editBanned',
    (params) => params.channel.channel_id === hall.id &&
      params.participant.user_id === carol.id &&
      !params.banned_rights.pFlags?.view_messages
  );
  expect(unbanReq.params.banned_rights.pFlags?.view_messages).toBeFalsy();
  await user.gone('.removed-users-container .chatlist-chat', 'Carol');
  await closeSidebarTab(user, '[data-testid="removed-users-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');

  // 2. Regular member in hidden-members supergroup sees CHAT_ADMIN_REQUIRED error handled
  await openDialog(user, 'Secret club');
  await openProfile(user);
  await user.click('[data-testid="peer-profile-members"]');
  await user.see('[data-testid="chat-members-tab"][data-ready="true"]');
  await user.see('[data-testid="peer-selector-error"]');
});
