import {CALL, openCallsTab, press, seeSameEmoji, withBob} from './call';
import {peerConnections} from '../../fakes/webrtc';
import {callsOf} from '../../telegramApi/world/calls';
import {CallPeer} from '../../telegramApi/world/callPeer';

test('Alice cancels during request, rejects forged keys, disconnects on ICE failure, and closes on migration', async() => {
  const {server, user, alice, bob, bobPhone} = await withBob((world, a, b) => world.addContact(a, b));
  const calls = callsOf(server);

  const holdRequest = server.hold('phone.requestCall');
  await openCallsTab(user);
  await user.click('[data-testid="create-new-call"]', 'Create New Call');
  await user.click('.popup-forward .chatlist-chat', 'Bob');
  await user.see(`${CALL} .call-title`, 'Bob');
  await holdRequest.next();
  await press(user, 'End');
  await user.gone(CALL);
  expect(server.requestsOf('phone.discardCall')).toHaveLength(0);

  holdRequest.release();
  const cancelReq = await server.request('phone.discardCall');
  expect(cancelReq.params.reason._).toBe('phoneCallDiscardReasonHangup');

  for(const verificationError of ['commitment', 'fingerprint']) {
    bobPhone.ring(alice, {verificationError});
    await user.see(`${CALL} .call-title`, 'Bob');
    await press(user, 'Accept');
    const rejected = await server.request('phone.discardCall', (p) => String(p.peer.id) === bobPhone.call.id);
    expect(rejected.params.reason._).toBe('phoneCallDiscardReasonDisconnect');
    expect(document.querySelectorAll(`${CALL} .call-emojis span`)).toHaveLength(0);
    await user.gone(CALL);
  }

  async function answer(phone) {
    phone.ring(alice);
    await user.see(`${CALL} .call-title`, 'Bob');
    await press(user, 'Accept');
    await seeSameEmoji(user, phone);
    await user.see(`${CALL} .call-subtitle`, '00:0');
  }

  await answer(bobPhone);
  const conn = peerConnections.at(-1);
  conn.connectionState = 'failed';
  conn.iceConnectionState = 'failed';
  conn.emit('iceconnectionstatechange');
  conn.emit('connectionstatechange');
  const iceDiscard = await server.request('phone.discardCall', (p) => String(p.peer.id) === bobPhone.call.id);
  expect(iceDiscard.params.reason._).toBe('phoneCallDiscardReasonDisconnect');
  await user.gone(CALL);

  const otherPhone = new CallPeer(server, bob);
  await answer(otherPhone);
  calls.discard(otherPhone.call, bob.id, {
    reason: {_: 'phoneCallDiscardReasonMigrateConferenceCall', slug: 'conf-slug-1'}
  });
  await user.gone(CALL);
  expect(server.requestsOf('phone.discardCall')).toHaveLength(4);
});
