import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {until} from '../user';
import {group, rights} from '../../telegramApi/world/groups';
import {giveViewportHeight} from './helpers';

it('browses a community from chat list, previews, joins, inherits mute, toggles collapse, pins, and leaves', async() => {
  giveViewportHeight(720);
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const charlie = world.addUser({firstName: 'Charlie', phone: '15550100003'});
  const guardBot = world.addUser({firstName: 'GuardBot', username: 'guardbot', bot: true});

  // Joined chats in the community (2 unread chats -> aggregate badge '2').
  const general = world.addChannel({title: 'General Updates', creator: bob, members: [alice]});
  const watercooler = world.addSupergroup({title: 'Watercooler', creator: bob, members: [alice, charlie]});
  group(watercooler).roles.set(alice.id, {
    inviterId: bob.id,
    date: world.now,
    adminRights: rights('chatAdminRights', ['delete_messages', 'ban_users'])
  });
  world.send(bob.id, general.peer, {text: 'General post'});
  world.send(charlie.id, watercooler.peer, {text: 'Watercooler msg'});

  // Viewable (unjoined, can_view_history: true), requestable, guard-bot, and hidden chats.
  const announcements = world.addChannel({title: 'Announcements', username: 'announcements', creator: bob});
  world.send(bob.id, announcements.peer, {text: 'Public announcement'});
  const devChat = world.addSupergroup({title: 'Dev Chat', creator: bob});
  world.send(bob.id, devChat.peer, {text: 'Welcome devs'});
  const guardChat = world.addSupergroup({title: 'Verified Lounge', creator: bob});
  guardChat.joinGuardBot = guardBot.id;
  const secretTeam = world.addSupergroup({title: 'Secret Team', creator: bob});

  // An inactive channel outside the community so CHANNELS_TOO_MUCH popup can list & leave it.
  const staleChannel = world.addChannel({title: 'Stale News', creator: bob, members: [alice]});
  staleChannel.inactive = true;
  world.send(bob.id, staleChannel.peer, {text: 'Old news'});
  world.read(alice.id, staleChannel.peer);

  const community = world.addCommunity({
    title: 'Engineering Hub',
    creator: bob,
    members: [alice, charlie],
    linkedPeers: [
      {peer: general.peer, visible: true},
      {peer: watercooler.peer, visible: true},
      {peer: announcements.peer, visible: true, canViewHistory: true},
      {peer: devChat.peer, visible: true},
      {peer: guardChat.peer, visible: true},
      {peer: secretTeam.peer, visible: false}
    ]
  });
  group(community).roles.set(alice.id, {
    inviterId: bob.id,
    date: world.now,
    adminRights: rights('chatAdminRights', ['delete_messages', 'ban_users', 'change_info'])
  });

  const {user} = await boot({server, accounts: [alice]});

  // 1. Folded community row with aggregate unread badge ('2'); joined child chats stay hidden from top list.
  const communitySel = `.chatlist-chat[data-community-dialog="true"][data-community-id="${community.id}"]`;
  await user.see(communitySel, 'Engineering Hub');
  await user.see(`${communitySel} .dialog-subtitle-badge-unread.is-visible`, '2');
  expect(document.querySelector(`.chatlist-chat[data-peer-id="${-general.id}"]`)).toBeNull();

  await user.see(`${communitySel} .dialog-subtitle`, 'Watercooler msg');
  server.device(alice).read(general);
  await user.see(`${communitySel} .dialog-subtitle-badge-unread.is-visible`, '1');
  server.device(bob).send(general, 'Updated announcement');
  await user.see(`${communitySel} .dialog-subtitle`, 'Updated announcement');
  await user.see(`${communitySel} .dialog-subtitle`, 'General Updates');
  await user.see(`${communitySel} .dialog-subtitle-badge-unread.is-visible`, '2');

  // 2. Pin community row via context menu (inputDialogPeerCommunity).
  await user.contextMenu(communitySel);
  await user.click('.btn-menu.active .btn-menu-item', 'Pin');
  const pinReq = await server.request('messages.toggleDialogPin', (p) => p.peer?._ === 'inputDialogPeerCommunity');
  expect(pinReq.params.pFlags.pinned).toBe(true);
  await user.see(`${communitySel} .dialog-subtitle-badge-pinned.is-visible`);

  // 3. Mute community -> updateNotifySettings (inputNotifyCommunity) + updateNotifySettings update -> row becomes muted.
  await user.contextMenu(communitySel);
  await user.click('.btn-menu.active .btn-menu-item', 'Mute');
  await user.see('.popup-mute');
  await user.click('[data-testid="mute-confirm"]');
  const muteReq = await server.request('account.updateNotifySettings', (p) => p.peer?._ === 'inputNotifyCommunity');
  expect(muteReq.params.settings.mute_until).toBeGreaterThan(0);
  await user.see(`${communitySel}.is-muted`);
  await user.gone('.popup-mute');

  // 4. Expand via "Show as Separate Chats" -> toggleCommunityCollapsedInDialogs(false) -> child rows appear & inherit muted state.
  await user.contextMenu(communitySel);
  await user.click('.btn-menu.active .btn-menu-item', 'Show as Separate Chats');
  const uncollapseReq = await server.request('communities.toggleCommunityCollapsedInDialogs');
  expect(!!uncollapseReq.params.pFlags?.collapsed).toBe(false);
  await user.gone(communitySel);
  await user.see(`.chatlist-chat[data-peer-id="${-general.id}"].is-muted`, 'General Updates');
  await user.see(`.chatlist-chat[data-peer-id="${-watercooler.id}"].is-muted`, 'Watercooler');

  // Preview/open Watercooler & test getParticipantJoinedChats from Delete->Ban in Watercooler.
  await user.click(`.chatlist-chat[data-peer-id="${-watercooler.id}"] .user-title`);
  await user.see('.chat.active .bubble', 'Watercooler msg');
  const msgBubble = [...document.querySelectorAll('.chat.active .bubble')].find((b) => b.textContent.includes('Watercooler msg'));
  msgBubble.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, button: 2}));
  await user.click('.btn-menu.active .btn-menu-item', 'Delete');
  await user.see('.popup-delete-megagroup-messages');
  await user.click('.popup-delete-megagroup-messages .row', 'Ban from the Community');
  await user.click('.popup-delete-megagroup-messages .popup-button.danger');
  await server.request('communities.getParticipantJoinedChats');
  await server.request('communities.toggleParticipantBanned');
  await user.gone('.popup-delete-megagroup-messages');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // Open community forum tab from channel header/chip or re-collapse; first open via direct collapse toggle on community or uncollapsed state:
  // Re-collapse community by visiting its CommunityForumTab via peer selector or world updateChannel? Wait: open via search/link or community-child-badge?
  // Note uncollapse hides community row; let's check clicking community badge or context menu isn't there when uncollapsed, so open CommunityForumTab by clicking any community badge or re-collapsing.
  const childBadge = document.querySelector(`.chatlist-chat[data-peer-id="${-general.id}"] [data-community-id]`);
  if(childBadge) {
    for(const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      childBadge.dispatchEvent(new MouseEvent(type, {bubbles: true, cancelable: true, button: 0}));
    }
  } else {
    // Re-collapse via server updateChannel if no clickable badge exists when uncollapsed
    community.collapsedInDialogs = true;
    world.publish(alice.id, {_: 'updateChannel', channel_id: community.id});
    await user.see(communitySel);
    await user.click(communitySel);
  }
  await user.see('[data-testid="community-forum-surface"][data-ready="true"]');
  await server.request('channels.getFullChannel', (p) => p.channel?.channel_id === community.id);

  // Sections rendered: joined, viewable, requestable, hidden.
  await user.see('.community-forum-section[data-section="joined"] .community-forum-item', 'General Updates');
  await user.see('.community-forum-section[data-section="viewable"] .community-forum-item', 'Announcements');
  await user.see('.community-forum-section[data-section="requestable"] .community-forum-item', 'Dev Chat');
  await user.see('.community-forum-section[data-section="hidden"] .community-forum-item', 'Secret Team');

  // Clicking hidden chat shows info toast without network call.
  await user.click('.community-forum-section[data-section="hidden"] .community-forum-item', 'Secret Team');
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  // Clicking viewable chat (Announcements) opens it cleanly in preview/view mode via messages.getHistory.
  await user.click('.community-forum-section[data-section="viewable"] .community-forum-item', 'Announcements');
  await user.see('.chat.active .bubble', 'Public announcement');

  // Clicking requestable chat (Dev Chat): first CHANNEL_PRIVATE toast, then CHANNELS_TOO_MUCH popup (leaving Stale News & retrying) -> succeeds!
  server.failNext('channels.joinChannel', 'CHANNEL_PRIVATE');
  await user.click('.community-forum-section[data-section="requestable"] .community-forum-item', 'Dev Chat');
  await user.see('.popup-confirmation .popup-button.primary');
  await user.click('.popup-confirmation .popup-button.primary');
  await user.gone('.popup-confirmation');
  await until(server, 'CHANNEL_PRIVATE on joinChannel', () => server.requestsOf('channels.joinChannel').some((r) => r.error?.type === 'CHANNEL_PRIVATE'));
  await user.see('.toast.is-visible');
  await user.click('body');
  await user.gone('.toast.is-visible');

  server.failNext('channels.joinChannel', 'CHANNELS_TOO_MUCH');
  await user.click('.community-forum-section[data-section="requestable"] .community-forum-item', 'Dev Chat');
  await user.see('.popup-confirmation .popup-button.primary');
  await user.click('.popup-confirmation .popup-button.primary');
  await user.gone('.popup-confirmation');
  await user.see('[data-testid="channels-too-much-popup-content"]');
  await user.click('[data-testid="channels-too-much-popup-content"] .chatlist-chat', 'Stale News');
  await user.click('.popup-limit .popup-button:first-child');
  await server.request('channels.leaveChannel', (p) => p.channel?.channel_id === staleChannel.id);
  const joinedDev = await until(server, 'Dev Chat joined', () => server.requestsOf('channels.joinChannel').some((r) => !r.error && r.params.channel?.channel_id === devChat.id));
  expect(joinedDev).toBeTruthy();
  await user.see('.community-forum-section[data-section="joined"] .community-forum-item', 'Dev Chat');

  // Guard-bot chat (Verified Lounge) triggers confirmGuardBotWebView -> messages.requestChatJoinWebView.
  await user.click('.community-forum-section[data-section="requestable"] .community-forum-item', 'Verified Lounge');
  await user.see('.popup-confirmation .popup-button.primary');
  await user.click('.popup-confirmation .popup-button.primary');
  await server.request('channels.joinChannel', (p) => !p.channel || p.channel.channel_id === guardChat.id);
  await user.see('.popup-confirmation:not(.hiding)', 'GuardBot');
  await user.click('.popup-confirmation:not(.hiding) .popup-button.primary');
  await server.request('messages.requestChatJoinWebView');
  await user.see('[data-testid="in-app-browser"]');
  await user.click('[data-testid="in-app-browser"] button');
  await user.gone('[data-testid="in-app-browser"]');

  // Re-collapse community if needed so its row is in chat list, then Leave Community via context menu.
  if(!document.querySelector(communitySel)) {
    await user.click('[data-testid="community-forum-more"]');
    await user.click('[data-testid="community-forum-collapse"]');
    await server.request('communities.toggleCommunityCollapsedInDialogs', (p) => !!p.pFlags?.collapsed);
    await user.see(communitySel);
  }
  const openLeaveConfirmation = async() => {
    await user.contextMenu(communitySel);
    await user.click('.btn-menu.active .btn-menu-item', 'Leave Community');
    await user.see('.popup-confirmation:not(.hiding) .popup-button.danger');
  };
  await openLeaveConfirmation();
  await user.click('.popup-confirmation:not(.hiding) .popup-button', 'Cancel');
  await user.gone('.popup-confirmation');
  const leftChannels = () => server.requestsOf('channels.leaveChannel').map(({params}) => params.channel.channel_id);
  expect(leftChannels()).not.toContain(community.id);
  await user.see(communitySel, 'Engineering Hub');
  await openLeaveConfirmation();
  await user.click('.popup-confirmation:not(.hiding) .popup-button.danger');
  await server.request('channels.leaveChannel', (p) => p.channel?.channel_id === community.id);
  await user.gone(communitySel);
  await user.gone('[data-testid="community-forum-surface"]');
  expect(leftChannels()).toEqual([staleChannel.id, community.id]);
  expect(server.requestsOf('messages.getHistory').map(({params}) => params.peer.channel_id)).not.toContain(secretTeam.id);
  const joinedChannels = server.requestsOf('channels.joinChannel').map(({params}) => params.channel.channel_id);
  expect(joinedChannels).not.toContain(secretTeam.id);
});
