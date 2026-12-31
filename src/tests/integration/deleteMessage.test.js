import {chatWithBob, chooseInMessageMenu, openChat, send} from './chat';

it('deletes a sent message', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');
  await send(user, 'Wrong chat');
  await user.see('.bubble.is-out.is-sent', 'Wrong chat');

  await chooseInMessageMenu(user, 'Wrong chat', 'Delete');
  await user.click('.popup-delete-chat button', 'Delete');

  // Ugram keeps a placeholder where a deleted message was.
  await user.see('.bubble.is-out.is-ugram-deleted', 'Deleted message');
  const {params} = await server.request('messages.deleteMessages');
  expect(params.id).toHaveLength(1);
  expect(server.world.history(alice.id, {_: 'peerUser', user_id: bob.id}).map((message) => message.message)).toEqual(['Hello Alice']);
});
