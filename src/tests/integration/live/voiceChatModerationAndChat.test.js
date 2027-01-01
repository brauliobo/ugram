import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice blocks a participant and moderates group call chat messages', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const group = server.world.addSupergroup({title: 'Moderation Room', creator: alice, members: [bob, carol]});
  server.world.send(bob.id, group.peer, {text: 'Opening call'});

  const calls = groupCallsOf(server);
  const {call} = calls.create(group, alice.id, {title: 'Moderation Room'});
  calls.join(call, bob.id, peerUser(bob), {muted: true});
  calls.join(call, carol.id, peerUser(carol), {muted: true});

  const bobGroup = server.world.addSupergroup({title: 'Members Room', creator: bob, members: [alice]});
  server.world.send(bob.id, bobGroup.peer, {text: 'Non-admin room'});
  const {call: bobCall} = calls.create(bobGroup, bob.id, {title: 'Members Room'});
  calls.join(bobCall, bob.id, peerUser(bob), {muted: false});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Moderation Room');
  await user.click('.chat.active .pinned-group-call-action-button', 'Join');
  await server.request('phone.joinGroupCall');

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} p[role="status"]`, '3 participants');
  await user.see(`${GROUP_CALL} .group-call-participant`, 'Bob');
  await user.see(`${GROUP_CALL} .group-call-participant`, 'Carol');

  // Block Carol from the voice chat -> confirmation -> contacts.block + channels.editBanned.
  await user.click(`${GROUP_CALL} .group-call-participant[data-peer-id="${carol.id}"] button[aria-label="Block participant"]`);
  await user.see('.popup-confirmation');
  await user.click('.popup-confirmation .popup-buttons button', 'Block participant');
  const blockReq = await server.request('contacts.block');
  const banReq = await server.request('channels.editBanned');
  expect(blockReq.params.id.user_id).toBe(carol.id);
  expect(banReq.params.participant.user_id).toBe(carol.id);
  expect(banReq.params.banned_rights.pFlags.view_messages).toBe(true);
  await user.gone(`${GROUP_CALL} .group-call-participant`, 'Carol');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');

  // Open in-call Stars summary panel.
  await user.click('.group-call-chat__stars-toggle');
  await user.see('[data-testid="group-call-stars"]');

  // Plain in-call chat with markdown formatting.
  await user.type('.group-call-chat__composer input[type="text"]', 'Hello **team**');
  await user.click('.group-call-chat__composer button[type="submit"]');
  const sendReq = await server.request('phone.sendGroupCallMessage');
  expect(sendReq.params.message.entities).toEqual([{_: 'messageEntityBold', offset: 6, length: 4}]);
  await user.see('.group-call-chat__message strong', 'team');

  // Bob sends two messages; Alice deletes one individually and clears the rest by participant.
  calls.sendMessage(call, peerUser(bob), {_: 'textWithEntities', text: 'First bob msg', entities: []});
  calls.sendMessage(call, peerUser(bob), {_: 'textWithEntities', text: 'Second bob msg', entities: []});
  await user.see('.group-call-chat__message', 'First bob msg');
  await user.see('.group-call-chat__message', 'Second bob msg');

  const firstMsgArticle = await user.see('.group-call-chat__message', 'First bob msg');
  firstMsgArticle.querySelector('button[aria-label="Delete message"]').click();
  await server.request('phone.deleteGroupCallMessages');
  await user.gone('.group-call-chat__message', 'First bob msg');
  await user.see('.group-call-chat__message', 'Second bob msg');

  const secondMsgArticle = await user.see('.group-call-chat__message', 'Second bob msg');
  secondMsgArticle.querySelector('button[aria-label="Delete all messages from this participant"]').click();
  await user.see('.popup-confirmation');
  await user.click('.popup-confirmation .popup-buttons button', 'Delete');
  await server.request('phone.deleteGroupCallParticipantMessages');
  await user.gone('.group-call-chat__message', 'Second bob msg');

  // Rejoin a call where Bob is creator and Alice is a non-admin: Alice can delete her own message, not Bob's.
  await user.click(`${GROUP_CALL} button[aria-label="Leave"]`);
  await user.click('.popup-end-video-chat button', 'Leave');
  await server.request('phone.leaveGroupCall');
  await user.gone(GROUP_CALL);

  await user.click('.chatlist-chat', 'Members Room');
  await user.see('.chat.active .bubble .translatable-message', 'Non-admin room');
  await user.click('.chat.active .pinned-group-call-action-button', 'Join');
  await server.request('phone.joinGroupCall', (p) => String(p.call.id) === String(bobCall.id));
  await user.see('.pinned-call:not(.hide) .topbar-call-title', 'Members Room');
  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');

  calls.sendMessage(bobCall, peerUser(bob), {_: 'textWithEntities', text: 'Admin note', entities: []});
  const bobNoteEl = await user.see('.group-call-chat__message', 'Admin note');
  await user.type('.group-call-chat__composer input[type="text"]', 'My question');
  await user.click('.group-call-chat__composer button[type="submit"]');
  const aliceNoteEl = await user.see('.group-call-chat__message', 'My question');
  const prevDeletes = new Set(server.requestsOf('phone.deleteGroupCallMessages'));
  bobNoteEl.querySelector('button[aria-label="Delete message"]').click();
  aliceNoteEl.querySelector('button[aria-label="Delete message"]').click();
  await server.request('phone.deleteGroupCallMessages', (_p, req) => !prevDeletes.has(req));
  await user.gone('.group-call-chat__message', 'My question');
  expect(server.requestsOf('phone.deleteGroupCallMessages')).toHaveLength(prevDeletes.size + 1);
  await user.see('.group-call-chat__message', 'Admin note');

  calls.discard(bobCall, bob.id);
  await user.gone(GROUP_CALL);
  await user.see('.pinned-call.hide');
});
