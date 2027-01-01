import {chatWithBob, messages, openChat, peerUser, send} from '../chat';

it('sends what was written offline once and shows what arrived meanwhile once', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  server.disconnect();
  await send(user, 'Written offline');
  await user.see('.bubble.is-out.is-sending', 'Written offline');
  server.device(bob).send(alice, 'Sent while you were away');

  server.reconnect();
  await user.see('.bubble.is-out.is-sent', 'Written offline');
  await user.see('.bubble.is-in', 'Sent while you were away');
  expect(messages().toSorted()).toEqual(['Hello Alice', 'Sent while you were away', 'Written offline']);
  expect(server.world.history(alice.id, peerUser(bob))).toHaveLength(3);
});
