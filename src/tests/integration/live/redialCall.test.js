import {CALL, chatWithPastCall, press, seeSameEmoji} from './call';

test('Alice calls Bob back, they turn their cameras on and she hangs up', async() => {
  const {user, bobPhone} = await chatWithPastCall();

  await user.click('.bubble-call');
  await user.see(`${CALL} .call-title`, 'Bob');
  await user.see(`${CALL} .call-subtitle`, 'Ringing');
  expect((await bobPhone.incoming()).pFlags.video).toBeUndefined();

  bobPhone.answer();
  await seeSameEmoji(user, bobPhone);
  await user.see(`${CALL} .call-subtitle`, '00:0');

  await press(user, 'Camera');
  await user.see(`${CALL} .call-video-container.small video`);
  await bobPhone.signals.next((message) => message.contents?.some((content) => content.type === 'video'));

  bobPhone.startVideo();
  await user.see(`${CALL} .call-video-container:not(.small) video`);

  await press(user, 'End');
  await user.gone(CALL);
  expect((await bobPhone.state('phoneCallDiscarded')).reason._).toBe('phoneCallDiscardReasonHangup');
  await user.see('.bubble-call-title', 'Outgoing');
});
