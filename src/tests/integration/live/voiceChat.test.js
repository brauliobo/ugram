import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice starts a voice chat, moderates, shares screen, sees remote video, leaves to the chat bar and ends it', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = server.world.addSupergroup({title: 'Design Team', creator: alice, members: [bob]});
  server.world.send(bob.id, group.peer, {text: 'Ready for the call?'});
  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Design Team');
  await user.see('.pinned-group-call.hide');

  // Start the voice chat from the chat menu.
  await user.click('.chat-utils > .btn-menu-toggle:not(.hide)');
  await user.click('.btn-menu.active .btn-menu-item', 'Video Chat');
  await server.request('phone.createGroupCall');
  const firstJoin = await server.request('phone.joinGroupCall');

  // While connected, the bar above the chat stays hidden and the active call banner appears.
  await user.see('.pinned-call:not(.hide) .topbar-call-title', 'Design Team');
  await user.see('.pinned-group-call.hide');
  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} h2`, 'Design Team');
  await user.see(`${GROUP_CALL} p[role="status"]`, '1 participant');
  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);
  await user.see(`${GROUP_CALL} .group-call-participant`, 'This is you');

  // Bob joins from another client; participants count and roster update.
  const calls = groupCallsOf(server);
  const call = group.call;
  calls.join(call, bob.id, peerUser(bob), {muted: true});
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');
  await user.see(`${GROUP_CALL} .group-call-participant`, 'Bob');

  // Self-mute and unmute.
  await user.click(`${GROUP_CALL} .group-call-microphone-button[aria-label="Unmute"]`);
  await user.see(`${GROUP_CALL}[data-mic-state="unmuted"]`);
  await user.click(`${GROUP_CALL} .group-call-microphone-button[aria-label="Mute"]`);
  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);

  // Bob unmutes, then Alice mutes Bob as an admin.
  calls.editParticipant(call, bob.id, peerUser(bob), {muted: false});
  await user.see(`${GROUP_CALL} .group-call-participant[data-peer-id="${bob.id}"]`, 'speaking');
  await user.click(`${GROUP_CALL} .group-call-participant[data-peer-id="${bob.id}"] button[aria-label="Mute"]`);
  await user.see(`${GROUP_CALL} .group-call-participant[data-peer-id="${bob.id}"]`, 'listening');

  // An admin restricts Alice, so she raises her hand and is later allowed to speak.
  calls.editParticipant(call, bob.id, peerUser(alice), {muted: true, canSelfUnmute: false});
  await user.see(`${GROUP_CALL}[data-mic-state="hand"]`);
  await user.click(`${GROUP_CALL} .group-call-microphone-button`);
  await user.see(`${GROUP_CALL} .group-call-participant[data-peer-id="${alice.id}"]`, 'wants to speak');
  calls.editParticipant(call, bob.id, peerUser(alice), {canSelfUnmute: true});
  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);

  // Bob turns his camera on after joining, and his video tile appears.
  calls.startVideo(call, peerUser(bob));
  await user.see(`${GROUP_CALL} .group-call-participant-video-container video`);

  // Alice starts and stops screen sharing.
  await user.click(`${GROUP_CALL} button[aria-label="Screen"]`);
  await server.request('phone.joinGroupCallPresentation');
  await user.see(`${GROUP_CALL} button[aria-label="Screen"].active`);
  await user.see(`${GROUP_CALL} [data-call-source="presentation"] video`);
  await user.click(`${GROUP_CALL} button[aria-label="Screen"]`);
  await server.request('phone.leaveGroupCallPresentation');
  await user.gone(`${GROUP_CALL} [data-call-source="presentation"]`);

  // Leaving without ending keeps the call alive and shows the bar above the chat.
  await user.click(`${GROUP_CALL} button[aria-label="Leave"]`);
  await user.click('.popup-end-video-chat button', 'Leave');
  await server.request('phone.leaveGroupCall');
  await user.gone(GROUP_CALL);
  await user.see('.pinned-call.hide');
  await user.see('.pinned-group-call:not(.hide) .pinned-group-call-subtitle', '1 participant');

  // Rejoin from the bar above the chat, then end the voice chat for everyone.
  await user.click('.pinned-group-call-action-button', 'Join');
  await server.request('phone.joinGroupCall', (_params, req) => req !== firstJoin);
  await user.see('.pinned-call:not(.hide) .topbar-call-title', 'Design Team');
  await user.click('.topbar-call-title');
  await user.see(GROUP_CALL);
  await user.click(`${GROUP_CALL} button[aria-label="Leave"]`);
  await user.click('.popup-end-video-chat .checkbox-field');
  await user.click('.popup-end-video-chat button', 'Leave');
  await server.request('phone.discardGroupCall');
  await user.gone(GROUP_CALL);
  await user.see('.pinned-group-call.hide');
});
