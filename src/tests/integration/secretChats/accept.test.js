import {chatWithBob} from '../chat';
import {openSecretChat} from './profile';
import {SecretDevice} from '../../telegramApi/namespaces/secretChats';

it('accepts an invitation, reads an encrypted reply and reports the sender', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  const other = new SecretDevice(server, bob.id, alice.id);
  await openSecretChat(user);
  await user.see('.secret-chat', 'Start Secret Chat');
  other.invite();
  await user.click('.secret-chat button:enabled', 'Accept');
  await server.request('messages.acceptEncryption');
  await server.request('messages.sendEncryptedService');
  await user.see('.secret-compose input:enabled');
  other.send('Private reply');
  await user.see('.secret-message', 'Private reply');
  await user.click('.secret-chat button', 'Report spam');
  await user.see('.secret-chat', 'Delete this secret chat');
  await user.click('.secret-chat button:enabled', 'Report spam');
  await user.gone('.secret-chat');
  expect(other.reported && other.deleted).toBe(true);
});
