import {CALL, chatWithPastCall} from './call';
import {texts} from '../user';

test('Alice calls Bob, who is busy', async() => {
  const {user, bobPhone} = await chatWithPastCall();

  await user.click('.bubble-call');
  await user.see(`${CALL} .call-subtitle`, 'Ringing');
  await bobPhone.incoming();
  bobPhone.decline();

  await user.gone(CALL);
  await user.see('.bubble-call-subtitle', 'Busy');
  expect(texts('.bubble-call-title')).toEqual(['Incoming Call', 'Outgoing Call']);
});
