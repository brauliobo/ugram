import {chatWithBob} from '../chat';
import {texts} from '../user';
import {requestSecretChat} from './profile';

it('requests a missing sequence and reveals the buffered message in order, only once', async() => {
  const {server, user} = await chatWithBob();
  const other = await requestSecretChat(user, server);
  other.accept();
  await user.see('.secret-compose input:enabled');
  const first = other.compose('First');
  const second = other.compose('Second');
  other.deliver(second);
  await server.request('messages.receivedQueue', ({max_qts}) => max_qts === 1);
  expect(other.resend).toEqual([0, 0]);
  expect(texts('.secret-message')).toEqual([]);
  other.deliver(first);
  await user.see('.secret-message', 'Second');
  other.deliver(first);
  await server.request('messages.receivedQueue', ({max_qts}) => max_qts === 3);
  expect(texts('.secret-message span[dir=auto]')).toEqual(['First', 'Second']);
});
