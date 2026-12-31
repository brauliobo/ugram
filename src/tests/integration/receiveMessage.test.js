import {chatWithBob, openChat} from './chat';

it('shows a message that arrives in the open chat', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  await server.device(bob).send(alice, 'Are you there?');

  await user.see('.bubble.is-in .translatable-message', 'Are you there?');
  await user.see('.chatlist-chat .dialog-subtitle', 'Are you there?');
});
