import {aliceWithContacts, closeSidebarTab, openDialog, openEditModal} from './setup';
import {texts, until} from '../user';

it('creates a community, links chats and bots, handles pending requests with undo, edits permissions, and admins', async() => {
  const {server, world, user, alice, bob, mainHall, helperBot, reqChat1, reqChat2, reqChat3, reqChat4} =
    await aliceWithContacts((world, {alice, bob}) => {
      world.addCommunity({title: 'Writing group', creator: alice});
      world.addCommunity({title: 'Book club', creator: bob, members: [alice]});
      const mainHall = world.addSupergroup({title: 'Main Hall', username: 'mainhall', creator: alice, members: [bob]});
      const extraChat = world.addSupergroup({title: 'Extra Lounge', username: 'extralounge', creator: alice, members: [bob]});
      world.send(alice.id, mainHall.peer, {text: 'Main hall live'});
      world.send(alice.id, extraChat.peer, {text: 'Extra lounge live'});
      const helperBot = world.addUser({firstName: 'HelperBot', username: 'helperbot', bot: true});
      helperBot.ownerId = alice.id;
      const reqChat1 = world.addSupergroup({title: 'Design Team', username: 'designteam', creator: bob});
      const reqChat2 = world.addChannel({title: 'Release Notes', members: [alice], creator: bob});
      const reqChat3 = world.addSupergroup({title: 'QA Room', forum: true, creator: bob});
      const reqChat4 = world.addSupergroup({title: 'Planning', creator: bob});
      world.send(bob.id, reqChat2.peer, {text: 'Current release'});
      return {mainHall, extraChat, helperBot, reqChat1, reqChat2, reqChat3, reqChat4};
    });

  // 1. Open Main Hall -> Edit modal -> Create Community -> fail with CHANNELS_TOO_MUCH -> retry and succeed.
  await openDialog(user, 'Main Hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-community"]');
  await user.see('[data-testid="community-add-group-tab"][data-ready="true"]');
  const communities = await user.see('[data-testid="community-add-group-list"]', 'Book club');
  expect(communities.textContent).toMatch(/Writing group.*Book club/);
  await user.click('[data-testid="community-add-group-create"]');
  await user.see('[data-testid="community-create-tab"]');

  await user.type('[data-testid="community-create-name"]', 'Builders Hub');
  await user.click('[data-testid="community-create-mode-admins"]');
  server.failNext('communities.create', 'CHANNELS_TOO_MUCH');
  await user.click('[data-testid="community-create-submit"]');
  await user.see('[data-testid="community-create-error"]');
  await user.click('body');
  await user.gone('.toast.is-visible');

  await user.click('[data-testid="community-create-submit"]');
  const createReq = await until(server, 'communities.create ok', () => server.requestsOf('communities.create').find((r) => !r.error));
  expect(createReq.params.title).toBe('Builders Hub');
  expect(createReq.params.peer.channel_id).toBe(mainHall.id);
  const modeReq = await server.request('messages.editChatDefaultBannedRights', (p) => !!p.banned_rights?.pFlags?.manage_linked_peers);
  expect(modeReq.params.banned_rights.pFlags.manage_linked_peers).toBe(true);
  const communityId = modeReq.params.peer.channel_id;
  const community = world.chats.get(communityId);

  await user.see('[data-testid="community-edit-tab"][data-ready="true"]');
  await user.see('[data-testid="community-edit-linked-peer"]', 'Main Hall');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // 2. Add HelperBot (searched, hidden) & Extra Lounge (visible) via AddChatToCommunityTab.
  await user.click('[data-testid="community-edit-add-chat"]');
  await user.see('[data-testid="community-add-chat-tab"][data-ready="true"]');
  await server.request('bots.getAdminedBots');
  await user.see('[data-testid="community-add-chat-candidates"]', 'Extra Lounge');
  await user.see('[data-testid="community-add-chat-candidates"]', 'HelperBot');

  await user.type('[data-testid="community-add-chat-search"]', 'Helper');
  await user.gone('[data-testid="community-add-chat-candidates"]', 'Extra Lounge');
  await user.click(`[data-testid="community-candidate-${helperBot.id}"]`);
  await user.see('[data-testid="community-chat-settings-tab"]');
  await user.click('[data-testid="community-chat-settings-hidden"]');
  await user.click('[data-testid="community-chat-settings-save"]');
  const linkBotReq = await server.request('communities.togglePeerLink', (p) => p.peer?._ === 'inputPeerUser');
  expect(linkBotReq.params.pFlags.hidden).toBe(true);
  await user.gone('[data-testid="community-chat-settings-tab"]');
  await user.gone('[data-testid="community-add-chat-tab"]');
  await user.see('[data-testid="community-edit-tab"][data-ready="true"]');
  await user.see('[data-testid="community-edit-linked-peer"][data-visibility="hidden"]', 'HelperBot');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  await user.click('[data-testid="community-edit-add-chat"]');
  await user.see('[data-testid="community-add-chat-tab"][data-ready="true"]');
  await user.click('[data-testid="community-add-chat-candidates"] .community-peer-row', 'Extra Lounge');
  await user.see('[data-testid="community-chat-settings-tab"]');
  await user.click('[data-testid="community-chat-settings-save"]');
  await server.request('communities.togglePeerLink', (p) => p.peer?._ === 'inputPeerChannel');
  await user.gone('[data-testid="community-chat-settings-tab"]');
  await user.gone('[data-testid="community-add-chat-tab"]');
  await user.see('[data-testid="community-edit-tab"][data-ready="true"]');
  await user.see('[data-testid="community-edit-linked-peer"][data-visibility="visible"]', 'Extra Lounge');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // 3. Edit title, description, and "All Members" add mode, closing tab after Save.
  await user.type('[data-testid="community-edit-name"]', 'Builders Guild');
  await user.type('[data-testid="community-edit-description"]', 'Engineering spaces');
  await user.click('[data-testid="community-edit-mode-all"]');
  await user.see('[data-testid="community-edit-save"]:not([disabled])');
  await user.click('[data-testid="community-edit-save"]');
  await server.request('channels.editTitle', (p) => p.channel?.channel_id === communityId);
  await server.request('messages.editChatAbout', (p) => p.peer?.channel_id === communityId);
  const openModeReq = await server.request('messages.editChatDefaultBannedRights', (p) => p.peer?.channel_id === communityId && !p.banned_rights?.pFlags?.manage_linked_peers);
  expect(!!openModeReq.params.banned_rights.pFlags?.manage_linked_peers).toBe(false);
  await user.gone('[data-testid="community-edit-tab"]');

  // Re-open EditCommunityTab from chat list and promote Bob as Admin -> admin count becomes '2'.
  await user.click('.chatlist-chat[data-community-dialog="true"]', 'Builders Guild');
  await user.see('[data-testid="community-forum-surface"][data-ready="true"]');
  await user.click('[data-testid="community-forum-more"]');
  await user.click('[data-testid="community-forum-edit"]');
  await user.see('[data-testid="community-edit-tab"][data-ready="true"]');
  await user.see('[data-testid="community-edit-administrators"]', '1');

  await user.click('[data-testid="community-edit-administrators"]');
  await user.see('[data-testid="chat-administrators-tab"][data-ready="true"]');
  await user.click('[data-testid="chat-administrators-add"]');
  await user.see('[data-testid="pick-user-popup"]');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Bob');
  await user.gone('[data-testid="pick-user-popup"]');
  await user.see('[data-testid="user-permissions-tab"][data-ready="true"]');
  await user.click('[data-testid="user-permissions-save"]');
  await user.see('.popup-confirmation');
  await user.click('.popup-confirmation .popup-button');
  await user.gone('.popup-confirmation');
  await server.request('channels.editAdmin', (p) => p.channel?.channel_id === communityId && p.user_id?.user_id === bob.id);
  await user.gone('[data-testid="user-permissions-tab"]');
  await closeSidebarTab(user, '[data-testid="chat-administrators-tab"]');
  await user.see('[data-testid="community-edit-administrators"]', '2');

  await user.click('[data-testid="community-edit-removed"]');
  await user.see('[data-testid="removed-users-tab"][data-ready="true"]');
  await user.click('[data-testid="removed-users-add"]');
  await user.click('[data-testid="pick-user-popup"] .chatlist-chat', 'Carol');
  await user.see('.removed-users-container .chatlist-chat', 'Carol');
  await user.see('[data-testid="community-edit-removed"]', '1');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');
  await user.contextMenu('.removed-users-container .chatlist-chat', 'Carol');
  await user.click('.btn-menu.active .btn-menu-item', 'Delete');
  await server.request('communities.toggleParticipantBanned', (p) => !!p.pFlags?.unban);
  await user.gone('.removed-users-container .chatlist-chat', 'Carol');
  await closeSidebarTab(user, '[data-testid="removed-users-tab"]');
  await user.see('[data-testid="community-edit-removed"]', '0');

  // 4. Pending requests: live arrival -> Add + Undo -> Add + CHAT_ADMIN_REQUIRED -> retry succeed -> Decline All.
  community.peerLinkRequests = [
    {peer: reqChat1.peer, requestedById: bob.id, visible: false},
    {peer: reqChat2.peer, requestedById: bob.id, visible: false},
    {peer: reqChat3.peer, requestedById: bob.id},
    {peer: reqChat4.peer, requestedById: bob.id, visible: false}
  ];
  world.publish(alice.id, {
    _: 'updatePendingJoinRequests',
    peer: community.peer,
    requests_pending: 4,
    recent_requesters: [bob.id]
  });
  await user.see('[data-testid="community-edit-pending"]', '4');
  await user.click('[data-testid="community-edit-pending"]');
  await user.see('[data-testid="community-pending-requests-tab"][data-ready="true"]');
  await user.see('[data-testid="community-pending-rows"]', 'Design Team');

  const popup = '.popup-community-private-chat';
  const actions = `${popup} .popup-footer-button`;
  const openRequest = async(title) => {
    await user.click('[data-testid="community-pending-request-row"]', title);
    await user.see(`${popup} [data-testid="media-header"]`, title);
    await user.see(`${popup} [data-icon="eye2"]`);
  };
  for(const title of ['Design Team', 'QA Room']) {
    await openRequest(title);
    expect(texts(actions)).toEqual(['Open Chat', 'Message Group Owner']);
    await user.click(`${popup} .popup-close`);
    await user.gone(popup);
  }
  await openRequest('Planning');
  expect(texts(actions)).toEqual(['Message Group Owner']);
  await user.see(popup, 'This group is invite-only');
  await user.click(actions, 'Message Group Owner');
  await user.gone(popup);
  await user.see('.chat.active .bubble', 'Hello Alice');

  await openRequest('Release Notes');
  expect(texts(actions)).toEqual(['Open Channel', 'Message Channel Owner']);
  await user.see(popup, 'This channel is invite-only');
  await user.see(`${popup} .community-subtitle`, '2 subscribers');
  await user.click(actions, 'Open Channel');
  await user.gone(popup);
  await user.see('.chat.active .bubble', 'Current release');

  // Stage Add on Design Team, then Undo in toast -> stays in list without calling togglePeerLinkRequestApproval.
  const designRow = await user.see('[data-testid="community-pending-request-row"]', 'Design Team');
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    designRow.querySelector('[data-testid="community-pending-add"]').dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('.toast.is-visible a', 'Undo');
  await user.click('.toast.is-visible a', 'Undo');
  await user.gone('.toast.is-visible');
  await user.see('[data-testid="community-pending-rows"]', 'Design Team');
  expect(server.requestsOf('communities.togglePeerLinkRequestApproval')).toHaveLength(0);

  // Stage Add on Design Team and commit -> CHAT_ADMIN_REQUIRED surfaces error, then retry succeeds!
  server.failNext('communities.togglePeerLinkRequestApproval', 'CHAT_ADMIN_REQUIRED');
  const designRow2 = await user.see('[data-testid="community-pending-request-row"]', 'Design Team');
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    designRow2.querySelector('[data-testid="community-pending-add"]').dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('.toast.is-visible');
  await user.click('body');
  await until(server, 'CHAT_ADMIN_REQUIRED on approval', () => server.requestsOf('communities.togglePeerLinkRequestApproval').some((r) => r.error?.type === 'CHAT_ADMIN_REQUIRED'));
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // Retry Add on Design Team -> commit by closing toast -> succeeds!
  const designRow3 = await user.see('[data-testid="community-pending-request-row"]', 'Design Team');
  for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    designRow3.querySelector('[data-testid="community-pending-add"]').dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
  }
  await user.see('.toast.is-visible');
  await user.click('body');
  await until(server, 'Design Team approved', () => server.requestsOf('communities.togglePeerLinkRequestApproval').some((r) => !r.error && !r.params.pFlags?.reject));
  await user.gone('.toast.is-visible');

  await user.gone('[data-testid="community-pending-request-row"]', 'Design Team');
  await user.see('[data-testid="community-pending-request-row"]', 'Release Notes');
  await user.see('[data-testid="community-edit-pending"]', '3');

  // Decline All remaining pending requests.
  await user.click('[data-testid="community-pending-decline-all"]');
  await user.see('.popup-confirmation .popup-button.danger');
  await user.click('.popup-confirmation .popup-button.danger');
  const declineAllReq = await server.request('communities.toggleAllPeerLinkRequestApproval', (p) => !!p.pFlags?.reject);
  expect(declineAllReq.params.pFlags.reject).toBe(true);
  await user.gone('[data-testid="community-pending-requests-tab"]');
  await user.gone('[data-testid="community-edit-pending"]');
  await user.see('[data-testid="community-edit-linked-peer"]', 'Design Team');
});
