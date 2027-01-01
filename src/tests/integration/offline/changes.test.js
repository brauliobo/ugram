import {chatWithBob, chooseInMessageMenu, openChat, peerUser, send} from '../chat';

it('applies edits and deletions offline and syncs only the final changes', async() => {
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    world.send(alice.id, peerUser(bob), {text: 'Meet on Monday'});
    world.send(alice.id, peerUser(bob), {text: 'Wrong chat'});
  });
  await openChat(user, 'Bob');
  await user.see('.bubble.is-out', 'Wrong chat');
  await user.see('.bubble.is-out', 'Meet on Monday');
  server.disconnect();
  await user.see('[data-testid="ugram-offline-banner"]');
  const edit = async(before, after) => {
    await chooseInMessageMenu(user, before, 'Edit');
    await send(user, after);
    await user.see('.bubble.is-out .translatable-message', after);
  };
  await edit('Meet on Monday', 'Meet on Tuesday');
  await edit('Meet on Tuesday', 'Meet on Friday');
  await chooseInMessageMenu(user, 'Wrong chat', 'Delete');
  await user.click('.popup-delete-chat button', 'Delete');
  await user.see('.bubble.is-out.is-ugram-deleted', 'Deleted message');
  expect(server.requestsOf('messages.editMessage')).toHaveLength(0);
  expect(server.requestsOf('messages.deleteMessages')).toHaveLength(0);

  server.reconnect();
  await server.request('messages.deleteMessages');
  await user.gone('[data-testid="ugram-outbox-pending-badge"]');
  expect(server.requestsOf('messages.editMessage').map(({params}) => params.message)).toEqual(['Meet on Friday']);
  expect(server.requestsOf('messages.deleteMessages')).toHaveLength(1);
  expect(server.world.history(alice.id, peerUser(bob)).map((message) => message.message)).toEqual(['Meet on Friday', 'Hello Alice']);
});
