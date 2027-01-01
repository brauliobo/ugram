import {chatWithBob} from '../chat';
import {requestSecretChat} from './profile';

it('accepts a fresh key from the second device and continues the same conversation', async() => {
  const {server, user} = await chatWithBob();
  const other = await requestSecretChat(user, server);
  other.accept();
  await user.see('.secret-compose input:enabled');
  other.send('Before');
  await user.see('.secret-message', 'Before');
  other.requestKey();
  await server.request('messages.receivedQueue', ({max_qts}) => max_qts === 2);
  other.commitKey();
  await server.request('messages.receivedQueue', ({max_qts}) => max_qts === 3);
  expect(other.rotated).toBe(true);
  other.send('After');
  await user.see('.secret-message', 'After');
  await user.see('.secret-message', 'Before');
});
