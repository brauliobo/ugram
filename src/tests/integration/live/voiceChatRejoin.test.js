import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice rejoins the voice chat automatically when the server drops her local source', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = server.world.addSupergroup({title: 'Standup', creator: alice, members: [bob]});
  server.world.send(bob.id, group.peer, {text: 'Join standup'});
  const calls = groupCallsOf(server);
  const {call} = calls.create(group, alice.id, {title: 'Daily Standup'});
  calls.join(call, bob.id, peerUser(bob), {muted: true});
  const checkHold = server.hold('phone.checkGroupCall');
  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Standup');
  await user.click('.pinned-group-call-action-button', 'Join');
  const firstJoin = await server.request('phone.joinGroupCall');
  const firstSsrc = JSON.parse(firstJoin.params.params.data).ssrc;

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} h2`, 'Daily Standup');

  // Wait for the liveness check, then drop Alice's source on the SFU so checkGroupCall returns [].
  const checkReq = await checkHold.next();
  calls.dropSource(call, firstSsrc);
  checkReq.respond();
  checkHold.release();

  // The app leaves the stale membership and rejoins with a fresh SSRC.
  const leaveReq = await server.request('phone.leaveGroupCall');
  expect(leaveReq.params.source >>> 0).toBe(firstSsrc >>> 0);
  const rejoinReq = await server.request('phone.joinGroupCall', (_params, req) => req !== firstJoin);
  expect(JSON.parse(rejoinReq.params.params.data).ssrc).not.toBe(firstSsrc);

  await user.see('.pinned-call:not(.hide) .topbar-call-title', 'Daily Standup');
  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');
});
