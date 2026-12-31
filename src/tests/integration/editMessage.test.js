import {chatWithBob, chooseInMessageMenu, openChat, send} from './chat';

it('edits a sent message', async() => {
  const {server, user} = await chatWithBob();
  await openChat(user, 'Bob');
  await send(user, 'Hi Bbo');
  await user.see('.bubble.is-out.is-sent', 'Hi Bbo');

  await chooseInMessageMenu(user, 'Hi Bbo', 'Edit');
  await send(user, 'Hi Bob');

  await user.see('.bubble.is-out .translatable-message', 'Hi Bob');
  await user.see('.bubble.is-out .time', 'edited');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hi Bob');
  expect((await server.request('messages.editMessage')).params.message).toBe('Hi Bob');
});
