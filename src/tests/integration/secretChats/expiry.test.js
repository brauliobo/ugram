import {chatWithBob} from '../chat';
import {openSecretChat} from './profile';

it('starts expiry on read and deletes an individual message for both devices', async() => {
  const {server, user} = await chatWithBob();
  await openSecretChat(user);
  await user.click('.secret-chat button:enabled', 'Start Secret Chat');
  await user.see('.secret-chat', 'Waiting for the other person');
  const other = server.secretDevice;
  other.accept();
  const timer = await user.see('.secret-timer select:enabled');
  timer.value = '1';
  timer.dispatchEvent(new Event('change', {bubbles: true}));
  await user.type('.secret-compose input:enabled', 'Short note');
  await user.click('.secret-compose button[type=submit]:enabled');
  await user.see('.secret-message.out', 'Short note');
  expect(other.ttl).toBe(1);
  expect(other.messages[0].ttl).toBe(1);
  other.markRead();
  await user.see('.secret-message.out', '✓✓');
  await user.gone('.secret-message.out', 'Short note');
  other.send('Another note');
  await user.click('.secret-message button[aria-label="Delete"]');
  await user.see('.secret-chat', 'Delete this message');
  await user.click('.secret-chat button:enabled', 'Delete');
  await user.see('.secret-compose input:enabled');
  await user.gone('.secret-message', 'Another note');
  expect(other.deletedIds).toHaveLength(1);
});
