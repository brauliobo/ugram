import {chatWithBob, chooseInMessageMenu, openChat, send} from '../chat';

it('shows a refused message as failed; it is deleted and sent again', async() => {
  const {server, user} = await chatWithBob();
  await openChat(user, 'Bob');

  server.failNext('messages.sendMessage', 'USER_IS_BLOCKED');
  await send(user, 'Hi Bob');
  await user.see('.bubble.is-out.is-error', 'Hi Bob');

  await chooseInMessageMenu(user, 'Hi Bob', 'Delete');
  await user.click('.popup.active button', 'Delete');
  await user.see('.bubble.is-out.is-ugram-deleted', 'Deleted message');

  await send(user, 'Hi Bob');
  await user.see('.bubble.is-out.is-sent', 'Hi Bob');
  expect(server.requestsOf('messages.sendMessage')).toHaveLength(2);
});
