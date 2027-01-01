import {CALL, chatWithPastCall} from '../live/call';

it('ends the call when the answer would make its key known', async() => {
  const {server, user, bobPhone} = await chatWithPastCall();
  bobPhone.secret = 0n;
  await user.click('.bubble-call');
  await bobPhone.incoming();
  bobPhone.answer();
  await bobPhone.state('phoneCallDiscarded');
  await user.gone(CALL);
  expect(server.requestsOf('phone.confirmCall')).toHaveLength(0);
});
