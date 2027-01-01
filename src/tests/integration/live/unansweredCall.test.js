import {CALL, chatWithPastCall, press} from './call';
import {all, texts, until} from '../user';

test('Alice calls Bob twice without an answer: she gives up, then the call rings out', async() => {
  const {server, user, bobPhone} = await chatWithPastCall();

  await user.click('.bubble-call');
  await user.see(`${CALL} .call-subtitle`, 'Ringing');
  await bobPhone.incoming();
  await press(user, 'End');
  await user.gone(CALL);
  await user.see('.bubble-call-title', 'Outgoing');

  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
  await user.click('.bubble-call');
  await user.see(`${CALL} .call-subtitle`, 'Ringing');
  await vi.advanceTimersByTimeAsync(45_000);
  vi.useRealTimers();
  await user.gone(CALL);

  await until(server, 'the third call in the chat', () => all('.bubble-call')[2]);
  expect(texts('.bubble-call-title')).toEqual(['Incoming Call', 'Outgoing Call', 'Outgoing Call']);
  expect(texts('.bubble-call-subtitle').slice(1)).toEqual([expect.stringContaining('Canceled'), expect.stringContaining('Canceled')]);
});
