import {chatWithBob} from '../chat';
import {requestSecretChat} from './profile';

it('shows cancellation when the other person declines before key agreement', async() => {
  const {server, user, alice} = await chatWithBob();
  const other = await requestSecretChat(user, server);
  server.deliver(alice.id, {
    _: 'updateEncryption', date: server.world.now,
    chat: {_: 'encryptedChatDiscarded', id: other.chat.id}
  });
  await user.see('.secret-chat', 'Secret chat cancelled');
  await user.gone('.secret-compose');
  expect(server.requestsOf('messages.sendEncryptedService')).toHaveLength(0);
});
