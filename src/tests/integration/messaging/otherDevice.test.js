import {chatWithBob, messages, openChat} from '../chat';

it('shows a message written on another device of the account as sent', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  server.device(alice).send(bob, 'From my phone');

  await user.see('.bubble.is-out', 'From my phone');
  await user.see('.chatlist-chat .dialog-subtitle', 'From my phone');
  expect(messages()).toEqual(['Hello Alice', 'From my phone']);
});
