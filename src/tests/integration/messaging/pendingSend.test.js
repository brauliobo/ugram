import {chatWithBob, openChat, send} from '../chat';

it('shows a message as sending until the server answers', async() => {
  const {server, user} = await chatWithBob();
  await openChat(user, 'Bob');
  const hold = server.hold('messages.sendMessage');

  await send(user, 'Hi Bob');
  const request = await hold.next();
  await user.see('.bubble.is-out.is-sending', 'Hi Bob');

  request.respond();
  await user.see('.bubble.is-out.is-sent', 'Hi Bob');
});
