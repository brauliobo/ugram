import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {until} from '../user';
import {
  chatlistInvitesMap,
  setDialogFilter,
  updateChatlistInvitePeers
} from '../../telegramApi/world/chatlist';
import {giveViewportHeight} from './helpers';

it('shares a folder by link, enforces eligibility, joins from another account link, updates, hides updates, and leaves', async() => {
  giveViewportHeight(720);
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const helperBot = world.addUser({firstName: 'HelperBot', username: 'helperbot', bot: true});

  const eligibleGroup = world.addSupergroup({title: 'Eligible Group', username: 'eligiblegrp', creator: alice, members: [bob]});
  const secondGroup = world.addSupergroup({title: 'Second Group', username: 'secondgrp', creator: alice, members: [bob]});
  const readonlyGroup = world.addSupergroup({title: 'Read-only Group', creator: bob, members: [alice]});
  const readonlyChannel = world.addChannel({title: 'Read-only Channel', creator: bob, members: [alice]});

  world.send(bob.id, eligibleGroup.peer, {text: 'Eligible hello'});
  world.send(bob.id, secondGroup.peer, {text: 'Second hello'});
  world.send(bob.id, readonlyGroup.peer, {text: 'Readonly group msg'});
  world.send(bob.id, readonlyChannel.peer, {text: 'Readonly channel msg'});
  world.send(bob.id, peerUser(alice), {text: 'Private ping'});
  world.send(helperBot.id, peerUser(alice), {text: 'Bot ping'});

  // Account-1 folder containing both shareable and non-shareable peers.
  setDialogFilter(world, alice.id, 2, {
    title: 'Team',
    include_peers: [eligibleGroup.peer, secondGroup.peer, readonlyGroup.peer, readonlyChannel.peer, peerUser(bob), peerUser(helperBot)]
  }, {notify: false});

  // Another user (Carol) owns a shared folder invite with public chats Alice hasn't joined yet.
  const packGroupA = world.addSupergroup({title: 'Pack Group A', username: 'packgroupa', creator: carol});
  const packChannelB = world.addChannel({title: 'Pack Channel B', username: 'packchannelb', creator: carol});
  const packGroupC = world.addSupergroup({title: 'Pack Group C', username: 'packgroupc', creator: carol});
  const packGroupD = world.addSupergroup({title: 'Pack Group D', username: 'packgroupd', creator: carol});
  world.send(carol.id, packGroupA.peer, {text: 'Welcome A'});
  world.send(carol.id, packChannelB.peer, {text: 'Welcome B'});
  world.send(carol.id, packGroupC.peer, {text: 'Welcome C'});
  world.send(carol.id, packGroupD.peer, {text: 'Welcome D'});

  chatlistInvitesMap(world).set('carol-pack', {
    slug: 'carol-pack',
    url: 'https://t.me/addlist/carol-pack',
    title: 'Community Pack',
    peers: [packGroupA.peer, packChannelB.peer],
    ownerId: carol.id,
    filterId: 9
  });

  const expiredText = 'Expired: https://t.me/addlist/expired-link';
  const expiredUrl = 'https://t.me/addlist/expired-link';
  const validText = 'Join pack: https://t.me/addlist/carol-pack';
  const validUrl = 'https://t.me/addlist/carol-pack';
  world.send(carol.id, peerUser(alice), {
    text: expiredText,
    entities: [{_: 'messageEntityUrl', offset: expiredText.indexOf(expiredUrl), length: expiredUrl.length}]
  });
  world.send(carol.id, peerUser(alice), {
    text: validText,
    entities: [{_: 'messageEntityUrl', offset: validText.indexOf(validUrl), length: validUrl.length}]
  });

  const {user} = await boot({server, accounts: [alice]});
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]', 'Team');

  // Open Edit Folder for Team -> Create invite link -> calls chatlists.exportChatlistInvite and opens SharedFolderTab.
  await user.contextMenu('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Edit folder');
  await user.see('[data-testid="edit-folder-tab"][data-ready="true"]');
  await user.click('[data-testid="edit-folder-create-link"]');
  const exportReq = await server.request('chatlists.exportChatlistInvite');
  expect(exportReq.params.chatlist.filter_id).toBe(2);
  await user.see('[data-testid="shared-folder-tab"][data-ready="true"]');

  const linkText = document.querySelector('[data-testid="shared-folder-copy-link"]').textContent.trim();
  expect(linkText).toContain('t.me/addlist/');

  // Eligibility & minimum selection rules.
  await user.see(`[data-testid="shared-peer-${-eligibleGroup.id}"][aria-checked="true"]`);
  await user.see(`[data-testid="shared-peer-${-secondGroup.id}"][aria-checked="true"]`);
  await user.see(`[data-testid="shared-peer-${-readonlyGroup.id}"][aria-disabled="true"]`);
  await user.see(`[data-testid="shared-peer-${-readonlyChannel.id}"][aria-disabled="true"]`);
  await user.see(`[data-testid="shared-peer-${bob.id}"][aria-disabled="true"]`);
  await user.see(`[data-testid="shared-peer-${helperBot.id}"][aria-disabled="true"]`);

  await user.click(`[data-testid="shared-peer-${-readonlyGroup.id}"]`);
  await user.see('.toast.is-visible', 'group chat');
  await user.click('body');
  await user.gone('.toast.is-visible');

  await user.click(`[data-testid="shared-peer-${-readonlyChannel.id}"]`);
  await user.see('.toast.is-visible', 'channel');
  await user.click('body');
  await user.gone('.toast.is-visible');

  await user.click(`[data-testid="shared-peer-${bob.id}"]`);
  await user.see('.toast.is-visible', 'private chats');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // Uncheck Second Group; trying to uncheck the last selected peer (Eligible Group) keeps it checked.
  await user.click(`[data-testid="shared-peer-${-secondGroup.id}"]`);
  await user.see(`[data-testid="shared-peer-${-secondGroup.id}"][aria-checked="false"]`);
  await user.click(`[data-testid="shared-peer-${-eligibleGroup.id}"]`);
  await user.see(`[data-testid="shared-peer-${-eligibleGroup.id}"][aria-checked="true"]`);
  await user.see('[data-testid="shared-folder-confirm"]:not(.hide)');

  // INVITE_PEERS_TOO_MUCH surfaces action error; retrying editExportedInvite succeeds.
  server.failNext('chatlists.editExportedInvite', 'INVITE_PEERS_TOO_MUCH');
  await user.click('[data-testid="shared-folder-confirm"]');
  await user.see('[data-testid="shared-folder-action-error"]');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');
  await user.click('[data-testid="shared-folder-confirm"]');
  const editInviteReq = await until(server, 'editExportedInvite ok', () => server.requestsOf('chatlists.editExportedInvite').find((r) => !r.error));
  expect(editInviteReq.params.peers).toHaveLength(1);
  await user.gone('[data-testid="shared-folder-tab"]');

  // Re-open Team folder -> getExportedInvites lists the invite; test CHATLISTS_TOO_MUCH on creating another link & delete link.
  await user.click('.sidebar-slider-item:has([data-testid="edit-folder-tab"]) .sidebar-close-button');
  await user.gone('[data-testid="edit-folder-tab"]');
  await user.contextMenu('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Edit folder');
  await user.see('[data-testid="edit-folder-tab"][data-ready="true"]');
  await server.request('chatlists.getExportedInvites');
  await user.see('[data-testid^="edit-folder-invite-"]');

  server.failNext('chatlists.exportChatlistInvite', 'CHATLISTS_TOO_MUCH');
  await user.click('[data-testid="edit-folder-create-link"]');
  await until(server, 'CHATLISTS_TOO_MUCH response', () => server.requestsOf('chatlists.exportChatlistInvite').some((r) => r.error?.type === 'CHATLISTS_TOO_MUCH'));
  await user.see('.popup-limit');
  await user.click('.popup-limit .popup-button:last-child');
  await user.gone('.popup-limit');

  await user.click('[data-testid^="edit-folder-invite-"]');
  await user.see('[data-testid="shared-folder-tab"][data-ready="true"]');
  await user.click('[data-testid="shared-folder-delete-link"]');
  await server.request('chatlists.deleteExportedInvite');
  await user.gone('[data-testid="shared-folder-tab"]');
  await user.click('.sidebar-slider-item:has([data-testid="edit-folder-tab"]) .sidebar-close-button');
  await user.gone('[data-testid="edit-folder-tab"]');

  // Open Carol's chat: click expired addlist link -> INVITE_SLUG_EXPIRED toast; click valid link -> join folder.
  await user.click('.chatlist-chat .user-title', 'Carol');
  await user.see('.chat.active .bubble', 'carol-pack');

  await user.click('.chat.active .bubble a[href*="expired-link"]');
  await server.request('chatlists.checkChatlistInvite', (p) => p.slug === 'expired-link');
  await user.see('.toast.is-visible', 'expired');
  await user.click('body');
  await user.gone('.toast.is-visible');

  await user.click('.chat.active .bubble a[href*="carol-pack"]');
  await server.request('chatlists.checkChatlistInvite', (p) => p.slug === 'carol-pack');
  await user.see('.popup-chatlist-invite');
  await user.see('.popup-chatlist-invite .chatlist-chat .user-title', 'Pack Group A');
  await user.see('.popup-chatlist-invite .chatlist-chat .user-title', 'Pack Channel B');

  // Uncheck Pack Channel B before joining so only Pack Group A joins initially.
  await user.click('.popup-chatlist-invite .chatlist-chat .user-title', 'Pack Channel B');
  await user.click('.popup-chatlist-invite-button');
  const joinReq = await server.request('chatlists.joinChatlistInvite');
  expect(joinReq.params.peers).toHaveLength(1);
  await user.gone('.popup-chatlist-invite');

  // Joined folder appears in folder tabs and shows Pack Group A.
  await user.see('#folders-tabs .menu-horizontal-div-item', 'Community Pack');
  const joinedTab = [...document.querySelectorAll('#folders-tabs .menu-horizontal-div-item')]
  .find((el) => el.textContent.includes('Community Pack'));
  const joinedFilterId = joinedTab.dataset.filterId;
  await user.click(`#folders-tabs .menu-horizontal-div-item[data-filter-id="${joinedFilterId}"]`);
  await server.request('chatlists.getChatlistUpdates');
  await user.see('.chatlist-top-notification-container.is-visible');
  await user.click('.chatlist-top-notification');
  await user.see('.popup-chatlist-invite');
  await user.click('.popup-chatlist-invite-button');
  await server.request('chatlists.joinChatlistUpdates');
  await user.gone('.popup-chatlist-invite');
  await user.gone('.chatlist-top-notification-container.is-visible');

  // Another update arrives (Pack Group D): switch away & back to see banner, then hide updates via context menu.
  updateChatlistInvitePeers(world, 'carol-pack', [packGroupA.peer, packChannelB.peer, packGroupD.peer]);
  await user.click('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"]');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"].active');
  await user.click(`#folders-tabs .menu-horizontal-div-item[data-filter-id="${joinedFilterId}"]`);
  await until(server, 'chatlist updates notification for Pack Group D', () => !!document.querySelector('.chatlist-top-notification-container.is-visible'));
  await user.contextMenu('.chatlist-top-notification');
  await user.click('.btn-menu.active .btn-menu-item', 'Hide from Chat List');
  await server.request('chatlists.hideChatlistUpdates');
  await user.gone('.chatlist-top-notification-container.is-visible');

  // Leave the shared folder via context menu Delete -> getLeaveChatlistSuggestions -> leaveChatlist.
  await user.contextMenu(`#folders-tabs .menu-horizontal-div-item[data-filter-id="${joinedFilterId}"]`);
  await user.click('.btn-menu.active .btn-menu-item', 'Delete');
  await server.request('chatlists.getLeaveChatlistSuggestions');
  await user.see('.popup-chatlist-invite');
  await user.click('.popup-chatlist-invite-button');
  await server.request('chatlists.leaveChatlist');
  await user.gone('.popup-chatlist-invite');
  await user.gone(`#folders-tabs .menu-horizontal-div-item[data-filter-id="${joinedFilterId}"]`);
});
