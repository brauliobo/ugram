import {chatWithBob, openChat, peerUser} from './chat';
import {texts} from './user';

it('opens a chat from the list with its history and marks it read', async() => {
  const {server, user, bob} = await chatWithBob((world, alice, bob) => {
    world.send(alice.id, peerUser(bob), {text: 'Hi Bob'});
    world.send(bob.id, peerUser(alice), {text: 'How are you?'});
  });

  await user.see('.chatlist-chat .dialog-subtitle-badge-unread.is-visible');
  await openChat(user, 'Bob');
  await user.see('.bubble .translatable-message', 'Hello Alice');

  expect(texts('.bubble .translatable-message')).toEqual(['Hello Alice', 'Hi Bob', 'How are you?']);
  expect((await server.request('messages.getHistory')).params.peer.user_id).toBe(bob.id);
  await server.request('messages.readHistory');
  await user.gone('.chatlist-chat .dialog-subtitle-badge-unread.is-visible');
});
