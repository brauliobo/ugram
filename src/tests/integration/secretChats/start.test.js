import {chatWithBob} from '../chat';
import {requestSecretChat} from './profile';

it('starts a device-only chat, compares keys, exchanges text and deletes the chat', async() => {
  const {server, user, bob} = await chatWithBob();
  const other = await requestSecretChat(user, server);
  expect((await server.request('messages.requestEncryption')).params.user_id.user_id).toBe(bob.id);
  other.accept();
  await user.click('.secret-chat button', 'Encryption Key');
  await user.see('.secret-picture');
  await user.click('.secret-chat button', 'Back');
  await user.type('.secret-compose input:enabled', 'Just us');
  await user.click('.secret-compose button[type=submit]:enabled');
  await user.see('.secret-message.out', 'Just us');
  expect(other.messages).toEqual([{ttl: 0, text: 'Just us'}]);
  expect(server.requestsOf('messages.sendMessage')).toHaveLength(0);
  await server.request('messages.setEncryptedTyping');
  server.deliver(other.chat.admin_id, {
    _: 'updateEncryptedChatTyping', chat_id: other.chat.id
  });
  await user.see('.secret-chat small', 'typing');
  other.send('Received');
  await user.see('.secret-message', 'Received');
  await server.request('messages.readEncryptedHistory');
  await server.request('messages.receivedQueue');
  await user.click('.secret-chat button', 'Delete');
  await user.see('.secret-chat', 'Delete this secret chat');
  await user.click('.secret-chat button', 'Delete');
  await user.gone('.secret-chat');
  expect(other.deleted).toBe(true);
});
