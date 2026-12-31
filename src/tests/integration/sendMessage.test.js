import {chatWithBob, openChat, send} from './chat';

it('sends a text message', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  await send(user, 'Hi Bob');

  await user.see('.bubble.is-out.is-sent .translatable-message', 'Hi Bob');
  await user.see('.chatlist-chat .dialog-subtitle', 'Hi Bob');
  const request = await server.request('messages.sendMessage');
  expect(request.params).toMatchObject({message: 'Hi Bob', peer: {user_id: bob.id}});
  expect(server.world.history(bob.id, {_: 'peerUser', user_id: alice.id})[0].message).toBe('Hi Bob');
});
