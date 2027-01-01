import {CALL, chatWithPastCall, press} from './call';

test('Alice closes refused calls and can hang up while her answer is still pending', async() => {
  const {server, user, alice, bobPhone} = await chatWithPastCall();

  server.failNext('phone.requestCall', 'USER_PRIVACY_RESTRICTED');
  await user.click('.bubble-call');
  await server.request('phone.requestCall');
  await user.gone(CALL);

  server.failNext('phone.receivedCall', 'CALL_PEER_INVALID');
  bobPhone.ring(alice);
  await bobPhone.state('phoneCallDiscarded');
  await user.gone(CALL);

  server.failNext('phone.acceptCall', 'CALL_ALREADY_ACCEPTED');
  bobPhone.ring(alice);
  await user.see(`${CALL} .call-title`, 'Bob');
  await press(user, 'Accept');
  await bobPhone.state('phoneCallDiscarded');
  await user.gone(CALL);

  const pending = server.hold('phone.acceptCall');
  bobPhone.ring(alice);
  await user.see(`${CALL} .call-title`, 'Bob');
  await press(user, 'Accept');
  const answer = await pending.next();
  await press(user, 'End');
  await bobPhone.state('phoneCallDiscarded');
  await user.gone(CALL);
  pending.release();
  expect(answer.error.type).toBe('CALL_ALREADY_DECLINED');
  expect(server.requestsOf('phone.discardCall')).toHaveLength(3);
});
