import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice sees her real muted state and an error message when the server refuses to unmute', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = server.world.addSupergroup({title: 'Voice Room', creator: alice, members: [bob]});
  server.world.send(bob.id, group.peer, {text: 'Join voice'});
  const calls = groupCallsOf(server);
  const {call} = calls.create(group, alice.id, {title: 'Voice Room'});
  calls.join(call, bob.id, peerUser(bob), {muted: true});
  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Voice Room');
  await user.click('.chat.active .pinned-group-call-action-button', 'Join');
  await server.request('phone.joinGroupCall');

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');
  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);

  server.failNext('phone.editGroupCallParticipant', 'GROUPCALL_FORBIDDEN');
  await user.click(`${GROUP_CALL} .group-call-microphone-button[aria-label="Unmute"]`);
  await server.request('phone.editGroupCallParticipant');

  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);
  await user.see('.toast', 'An error occurred');
});
