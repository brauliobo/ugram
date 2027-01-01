import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {setNextSsrc} from '../../fakes/webrtc';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice rejoins the voice chat automatically when the server drops her signed SSRC local source', async() => {
  setNextSsrc(0x80001000);
  try {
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
    vi.useFakeTimers({toFake: ['setInterval', 'clearInterval']});
    await user.click('.pinned-group-call-action-button', 'Join');
    const firstJoin = await server.request('phone.joinGroupCall');
    const firstSsrc = JSON.parse(firstJoin.params.params.data).ssrc;
    expect(firstSsrc).toBeLessThan(0);
    expect(firstSsrc >>> 0).toBeGreaterThanOrEqual(0x80000000);

    await user.click('.topbar-call-title');
    await user.see(`${GROUP_CALL} h2`, 'Daily Standup');

    // While the first check is in flight, a 5 s interval tick must not send a concurrent check.
    const check1 = await checkHold.next();
    expect(check1.params.sources[0]).toBeLessThan(0);
    await vi.advanceTimersByTimeAsync(5000);
    expect(server.requestsOf('phone.checkGroupCall')).toHaveLength(1);

    // When the signed Int32 source is echoed by the server, it matches without rejoining.
    check1.respond();
    await vi.advanceTimersByTimeAsync(5000);
    const check2 = await checkHold.next();
    expect(server.requestsOf('phone.joinGroupCall')).toHaveLength(1);

    // Drop Alice's source on the SFU so the check returns [] and triggers rejoin.
    calls.dropSource(call, firstSsrc);
    check2.respond();
    checkHold.release();
    vi.useRealTimers();

    // The app leaves the stale membership and rejoins with a fresh SSRC.
    const leaveReq = await server.request('phone.leaveGroupCall');
    expect(leaveReq.params.source >>> 0).toBe(firstSsrc >>> 0);
    const rejoinReq = await server.request('phone.joinGroupCall', (_params, req) => req !== firstJoin);
    expect(JSON.parse(rejoinReq.params.params.data).ssrc).not.toBe(firstSsrc);

    await user.see('.pinned-call:not(.hide) .topbar-call-title', 'Daily Standup');
    await user.click('.topbar-call-title');
    await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');
  } finally {
    setNextSsrc(1000);
  }
});
