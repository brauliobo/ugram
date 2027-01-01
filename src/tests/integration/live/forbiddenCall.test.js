import {CALL, chatWithPastCall} from './call';
import {all} from '../user';

test('Alice cannot call Bob, whose privacy settings forbid it', async() => {
  const {server, user} = await chatWithPastCall((bob) => bob.callsPrivate = true);

  await user.click('.bubble-call');

  await user.see('.popup', 'Sorry, you cannot call Bob because of their privacy settings.');
  expect(all(CALL)).toEqual([]);
  expect(server.requestsOf('phone.requestCall')).toEqual([]);
});
