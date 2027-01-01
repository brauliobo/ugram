import {
  aliceWithContacts,
  closeSidebarTab,
  openDialog,
  openEditModal,
  SHARED_MEDIA_TAB
} from './setup';
import {
  addInviteImporter,
  addJoinRequest,
  exportInvite,
  inviteView,
  pendingRequestsUpdate
} from '../../telegramApi/world/invites';

it('creates, edits, filters, inspects, revokes and deletes invite links and manages join requests', async() => {
  const {server, world, user, alice, bob, carol, dave, news, hall, vipInvite, oldInvite, reqInvite, reqUsers, vipLink, oldLink, reqLink} =
    await aliceWithContacts((world, {alice, bob, carol, dave}) => {
      const reqUsers = Array.from({length: 52}, (_, i) =>
        world.addUser({firstName: `Req${String(i + 1).padStart(2, '0')}`, phone: `15550300${String(i + 1).padStart(3, '0')}`})
      );

      const news = world.addChannel({title: 'Daily news', creator: alice});
      exportInvite(world, news, alice.id, {permanent: true});
      const vipInvite = exportInvite(world, news, alice.id, {title: 'VIP', usageLimit: 5});
      addInviteImporter(world, vipInvite, bob.id);
      addInviteImporter(world, vipInvite, reqUsers[0].id);

      const oldInvite = exportInvite(world, news, alice.id, {title: 'Old link'});
      oldInvite.revoked = true;

      const reqInvite = exportInvite(world, news, alice.id, {title: 'Joiners', requestNeeded: true});
      addJoinRequest(world, news, carol.id, {invite: reqInvite, about: 'Reader'});

      const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
      exportInvite(world, hall, alice.id, {permanent: true});
      const hallInvite = exportInvite(world, hall, alice.id, {title: 'Hall gate', requestNeeded: true});
      for(const applicant of reqUsers) {
        addJoinRequest(world, hall, applicant.id, {invite: hallInvite});
      }
      world.send(alice.id, hall.peer, {text: 'Opening poll'});

      return {
        news,
        hall,
        vipInvite,
        oldInvite,
        reqInvite,
        reqUsers,
        vipLink: inviteView(vipInvite).link,
        oldLink: inviteView(oldInvite).link,
        reqLink: inviteView(reqInvite).link
      };
    });

  // 1. Invite links CRUD, remaining-limit editing, importers, request approval on link detail, revoke & delete
  await openDialog(user, 'Daily news');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-invite-links"]');
  await user.see('[data-testid="chat-invite-links-tab"][data-ready="true"]');

  // Create a new link with title, usage limit and request_needed
  await user.click('[data-testid="chat-invite-links-create"]');
  await user.see('[data-testid="edit-chat-invite-link-tab"][data-ready="true"]');
  await user.type('[data-testid="edit-chat-invite-link-title"]', 'Beta Access');
  await user.type('[data-testid="edit-chat-invite-link-limit"]', '10');
  await user.click('[data-testid="edit-chat-invite-link-request-needed"]');
  await user.click('[data-testid="edit-chat-invite-link-save"]:not(.hide)');
  await user.gone('[data-testid="edit-chat-invite-link-tab"]');

  const createReq = await server.request('messages.exportChatInvite', (params) => params.title === 'Beta Access');
  expect(createReq.params.usage_limit).toBe(10);
  expect(createReq.params.pFlags.request_needed).toBe(true);
  await user.see('[data-testid="chat-invite-links-active"]', 'Beta Access');

  // Filter links
  await user.type('[data-testid="chat-invite-links-filter"]', 'Beta');
  await user.gone(`[data-testid="chat-invite-link-row-${vipLink}"]`);
  await user.see('[data-testid="chat-invite-links-active"]', 'Beta Access');
  await user.type('[data-testid="chat-invite-links-filter"]', '');
  await user.see(`[data-testid="chat-invite-link-row-${vipLink}"]`, '2/5');

  // Edit VIP: initial limit reflects remaining uses (5 - 2 = 3), rename to VIP Extended
  await user.click(`[data-testid="chat-invite-link-row-${vipLink}"] + .ds-row__actions [data-testid="chat-invite-link-edit"]`);
  await user.see('[data-testid="edit-chat-invite-link-tab"][data-ready="true"]');
  const limitInput = await user.see('[data-testid="edit-chat-invite-link-limit"]');
  expect(limitInput.value).toBe('3');
  await user.type('[data-testid="edit-chat-invite-link-title"]', 'VIP Extended');
  await user.click('[data-testid="edit-chat-invite-link-save"]:not(.hide)');
  await user.gone('[data-testid="edit-chat-invite-link-tab"]');
  await user.see(`[data-testid="chat-invite-link-row-${vipLink}"]`, 'VIP Extended');

  // Open Joiners link detail -> search and approve Carol
  await user.click(`[data-testid="chat-invite-link-row-${reqLink}"]`);
  await user.see('[data-testid="chat-invite-link-tab"]');
  await user.see(`[data-testid="chat-invite-importer-${carol.id}"]`, 'Carol');
  await user.click(`[data-testid="chat-invite-approve-${carol.id}"]`);
  const approveCarolReq = await server.request(
    'messages.hideChatJoinRequest',
    (params) => params.peer.channel_id === news.id && params.user_id.user_id === carol.id
  );
  expect(approveCarolReq.params.pFlags.approved).toBe(true);
  expect(news.members.has(carol.id)).toBe(true);
  await user.gone(`[data-testid="chat-invite-importer-${carol.id}"]`);
  await closeSidebarTab(user, '[data-testid="chat-invite-link-tab"]');

  // Open VIP Extended detail -> verify importers, search, copy link, revoke from detail
  await user.click(`[data-testid="chat-invite-link-row-${vipLink}"]`);
  await user.see('[data-testid="chat-invite-link-tab"]');
  await user.see('[data-testid="chat-invite-link-url"]', vipLink);
  await user.see(`[data-testid="chat-invite-importer-${bob.id}"]`, 'Bob');
  await user.see(`[data-testid="chat-invite-importer-${reqUsers[0].id}"]`, 'Req01');
  await user.type('[data-testid="chat-invite-link-search"]', 'Bob');
  await user.gone(`[data-testid="chat-invite-importer-${reqUsers[0].id}"]`);
  await user.see(`[data-testid="chat-invite-importer-${bob.id}"]`, 'Bob');
  await user.click('[data-testid="chat-invite-link-copy"]');
  await user.see('.toast');
  await user.click('body');
  await user.gone('.toast');
  await user.click('[data-testid="chat-invite-link-revoke-detail"]');
  await user.gone('[data-testid="chat-invite-link-tab"]');
  await user.see(`[data-testid="chat-invite-link-revoked-${vipLink}"]`);

  // Delete one revoked link, then delete all remaining revoked links
  await user.click(`[data-testid="chat-invite-link-revoked-${oldLink}"] [data-testid="chat-invite-link-delete"]`);
  await server.request('messages.deleteExportedChatInvite', (params) => params.link === oldLink);
  await user.gone(`[data-testid="chat-invite-link-revoked-${oldLink}"]`);

  await user.click('[data-testid="chat-invite-links-delete-all"]');
  await server.request('messages.deleteRevokedExportedChatInvites', (params) => params.peer.channel_id === news.id);
  await user.gone(`[data-testid="chat-invite-link-revoked-${vipLink}"]`);

  await closeSidebarTab(user, '[data-testid="chat-invite-links-tab"]');
  await closeSidebarTab(user, SHARED_MEDIA_TAB);
  await user.gone('body.is-right-column-shown');

  // 2. Supergroup join requests plate, live updatePendingJoinRequests, paging, search, error, approve & dismiss
  await openDialog(user, 'Town hall');
  await user.see('.chat.active .pinned-requests-primary-button:not(.hide)', '52 Join Requests');

  addJoinRequest(world, hall, dave.id, {invite: hall.invites[1]});
  world.publish(alice.id, pendingRequestsUpdate(hall));
  await user.see('.chat.active .pinned-requests-primary-button:not(.hide)', '53 Join Requests');

  await user.click('.chat.active .pinned-requests-primary-button:not(.hide)');
  await user.see('[data-testid="chat-requests-tab"]');
  await user.see(`[data-testid="chat-request-row-${reqUsers[0].id}"]`, 'Req01');
  await user.see('[data-testid="chat-requests-load-more"]');

  // Load page 2 -> Dave appears
  await user.click('[data-testid="chat-requests-load-more"]');
  const pagedReq = await server.request(
    'messages.getChatInviteImporters',
    (params) => params.peer.channel_id === hall.id && params.offset_user?.user_id === reqUsers[49].id
  );
  expect(pagedReq.params.pFlags.requested).toBe(true);
  await user.see(`[data-testid="chat-request-row-${dave.id}"]`, 'Dave');

  // Search Dave -> handle USER_ALREADY_PARTICIPANT once -> approve Dave cleanly
  await user.type('[data-testid="chat-requests-search"]', 'Dave');
  await user.gone(`[data-testid="chat-request-row-${reqUsers[0].id}"]`);
  server.failNext('messages.hideChatJoinRequest', 'USER_ALREADY_PARTICIPANT');
  await user.click(`[data-testid="chat-request-add-${dave.id}"]`);
  const failedApprove = await server.request(
    'messages.hideChatJoinRequest',
    (params) => params.peer.channel_id === hall.id && params.user_id.user_id === dave.id
  );
  expect(failedApprove.error?.type).toBe('USER_ALREADY_PARTICIPANT');
  await user.see('[data-testid="review-error"]', 'An error occurred');
  await user.see(`[data-testid="chat-request-row-${dave.id}"]`);
  await user.see(`[data-testid="chat-request-add-${dave.id}"]:not([disabled])`);

  await user.click(`[data-testid="chat-request-add-${dave.id}"]:not([disabled])`);
  await user.gone(`[data-testid="chat-request-row-${dave.id}"]`);
  expect(hall.members.has(dave.id)).toBe(true);
  await user.see('.chat.active .pinned-requests-primary-button:not(.hide)', '52 Join Requests');

  // Clear search -> dismiss Req01 -> close requests tab & hide plate
  await user.type('[data-testid="chat-requests-search"]', '');
  await user.see(`[data-testid="chat-request-row-${reqUsers[0].id}"]`);
  await user.click(`[data-testid="chat-request-dismiss-${reqUsers[0].id}"]`);
  const dismissReq = await server.request(
    'messages.hideChatJoinRequest',
    (params) => params.peer.channel_id === hall.id && params.user_id.user_id === reqUsers[0].id && !params.pFlags?.approved
  );
  expect(dismissReq.params.pFlags?.approved).toBeFalsy();
  await user.gone(`[data-testid="chat-request-row-${reqUsers[0].id}"]`);
  await user.see('.chat.active .pinned-requests-primary-button:not(.hide)', '51 Join Requests');

  await user.click(`[data-testid="chat-request-row-${reqUsers[1].id}"]`);
  await user.see('.chat.active .chat-info .peer-title', 'Req02');
  await closeSidebarTab(user, '[data-testid="chat-requests-tab"]');
  await user.gone('body.is-right-column-shown');

  await openDialog(user, 'Town hall');
  await user.click('.chat.active .pinned-requests-close');
  await user.see('.chat.active .pinned-requests-primary-button.hide');
});
