import {CALL, openCallsTab, pastCall, press, withBob} from './call';
import {all, texts} from '../user';

const ROW = '[data-testid="call-row"]';

test('Alice reads her recent calls and calls Bob back from one of them', async() => {
  const {user, bobPhone} = await withBob((world, alice, bob) => {
    pastCall(world, bob, alice, {duration: 65});
    pastCall(world, alice, bob, {duration: 7, video: true});
    pastCall(world, bob, alice, {reason: 'Missed'});
    pastCall(world, bob, alice, {reason: 'Busy'});
    pastCall(world, alice, bob, {reason: 'Busy'});
  });

  await openCallsTab(user);
  await user.see(`${ROW} .calls-row__title`, 'Bob');
  await user.see(`${ROW} .calls-row__subtitle`, '1 min 5 sec');
  expect(texts(`${ROW} .calls-row__subtitle`)).toEqual([
    expect.stringMatching(/Outgoing$/),
    expect.stringMatching(/Missed$/),
    expect.stringMatching(/Missed$/),
    expect.stringMatching(/Outgoing \(7 sec\)$/),
    expect.stringMatching(/Incoming \(1 min 5 sec\)$/)
  ]);
  expect(all(`${ROW} .calls-row__redial-icon`).map((icon) => icon.classList.contains('tgico-videocamera')))
  .toEqual([false, false, false, true, false]);
  expect(all(`${ROW} .calls-row__status-icon.tgico-arrow_next`)).toHaveLength(2);
  expect(all(`${ROW} .calls-row__status-icon.tgico-arrow_prev`)).toHaveLength(3);
  expect(all(`${ROW} .calls-row__subtitle--missed`)).toHaveLength(2);
  expect(all(`${ROW} .call-avatar-native[role="img"]`)).toHaveLength(5);
  expect(all(`${ROW} time[datetime]`)).toHaveLength(5);
  expect(texts(`${ROW} time`)).not.toContain('');
  expect(all('[data-testid="calls-load-more"]')).toHaveLength(0);

  await user.click(ROW, '(7 sec)');
  await user.see(`${CALL} .call-title`, 'Bob');
  await bobPhone.incoming();
  await press(user, 'End');
  await user.gone(CALL);
});
