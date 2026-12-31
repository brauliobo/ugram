import {chatWithBob, openChat, send} from './chat';

it('shows that a sent message was read', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');
  await send(user, 'Read me');
  await user.see('.bubble.is-out.is-sent', 'Read me');

  await server.device(bob).read(alice);

  await user.see('.bubble.is-out.is-read', 'Read me');
});
