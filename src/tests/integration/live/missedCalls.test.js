import {CALL, press, withBob} from './call';
import {openChat} from '../chat';
import {texts} from '../user';

test('Alice declines one call from Bob and misses the next', async() => {
  const {user, alice, bobPhone} = await withBob();

  bobPhone.ring(alice);
  await user.see(`${CALL} .call-title`, 'Bob');
  await press(user, 'Decline');
  await user.gone(CALL);
  await bobPhone.state('phoneCallDiscarded');

  bobPhone.ring(alice, {video: true});
  await user.see(`${CALL} .call-title`, 'Bob');
  bobPhone.hangUp({reason: 'phoneCallDiscardReasonMissed'});
  await user.gone(CALL);

  await openChat(user, 'Bob');
  await user.see('.bubble-call-subtitle', 'Missed');
  expect(texts('.bubble-call-title')).toEqual(['Incoming Call', 'Incoming Video Call']);
  expect(texts('.bubble-call-subtitle')).toEqual([expect.stringContaining('Canceled'), expect.stringContaining('Missed')]);
});
