import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal, SHARED_MEDIA_TAB} from './setup';

it('restricts a member, edits their member rank, and clears the exception', async() => {
  const {server, user, carol, hall} =
    await aliceWithContacts((world, {alice, bob, carol}) => {
      const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob, carol]});
      return {hall};
    });

  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-permissions"]');
  await user.see('[data-testid="group-permissions-tab"][data-ready="true"]');

  // Add Carol as restricted exception
  await user.click('[data-testid="group-permissions-exception-add-button"]');
  await user.see('[data-testid="pick-user-popup"]');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Carol');
  await user.gone('[data-testid="pick-user-popup"]');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');

  // Disable sendPhotos and set member rank
  await user.click('[data-testid="user-permissions-field-sendPhotos"] input');
  await user.type('[data-testid="user-permissions-member-rank-input"]', 'Lurker');
  await user.click('[data-testid="user-permissions-save"]');
  await user.gone('[data-testid="user-permissions-tab"]');

  const banReq = await server.request(
    'channels.editBanned',
    (params) => params.channel.channel_id === hall.id && params.participant.user_id === carol.id
  );
  expect(banReq.params.banned_rights.pFlags.send_photos).toBe(true);
  const rankReq = await server.request(
    'messages.editChatParticipantRank',
    (params) => params.peer.channel_id === hall.id && params.participant.user_id === carol.id
  );
  expect(rankReq.params.rank).toBe('Lurker');

  // Verify Carol appears in exceptions list, open and clear exception
  await user.see('[data-testid="group-permissions-exceptions-list"] .group-permissions-exception-row', 'Carol');
  await user.see('[data-testid="group-permissions-exceptions-list"] .group-permissions-exception-row', 'no photos');
  await user.click('[data-testid="group-permissions-exceptions-list"] .group-permissions-exception-row', 'Carol');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.click('[data-testid="user-permissions-clear-exception"]');
  await user.gone('[data-testid="user-permissions-tab"]');

  const clearReq = await server.request(
    'channels.editBanned',
    (params) => params.channel.channel_id === hall.id &&
      params.participant.user_id === carol.id &&
      !params.banned_rights.pFlags?.send_photos
  );
  expect(clearReq.params.banned_rights.pFlags?.send_photos).toBeFalsy();
  await user.gone('[data-testid="group-permissions-exceptions-list"] .group-permissions-exception-row', 'Carol');
  await closeSidebarTab(user, '[data-testid="group-permissions-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');
});
