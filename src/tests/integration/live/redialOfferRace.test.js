import {CALL, chatWithPastCall, press, seeSameEmoji} from './call';

test('Alice sees Bob’s video when his camera offer arrives while hers is pending', async() => {
  const {user, bobPhone} = await chatWithPastCall();

  await user.click('.bubble-call');
  await bobPhone.incoming();
  bobPhone.answer();
  await seeSameEmoji(user, bobPhone);
  await user.see(`${CALL} .call-subtitle`, '00:0');

  bobPhone.deferAnswers = true;
  await press(user, 'Camera');
  await user.see(`${CALL} .call-video-container.small video`);
  await bobPhone.signals.next((message) => message.contents?.some((content) => content.type === 'video'));

  bobPhone.startVideo();
  bobPhone.flushAnswers();
  await user.see(`${CALL} .call-video-container:not(.small) video`);

  await press(user, 'End');
  await user.gone(CALL);
});
