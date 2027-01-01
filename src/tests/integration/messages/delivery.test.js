import {chatWithBob, openChat, peerUser} from '../chat';

it('reports requested deliveries while receiving history, excluding expired requests', async() => {
  const {user, server, alice, bob} = await chatWithBob((world, alice, bob) => {
    const incoming = () => world.history(alice.id, peerUser(bob))[0];
    incoming().reportDeliveryUntil = world.now - 86400;
    world.send(bob.id, peerUser(alice), {text: 'Delivery requested'});
    incoming().reportDeliveryUntil = world.now + 86400;
  });
  await openChat(user, 'Bob');
  await user.see('.bubble.is-in', 'Delivery requested');
  const {params} = await server.request('messages.reportMessagesDelivery');
  const history = server.world.history(alice.id, peerUser(bob));
  expect(params.id).toEqual([history[0].id]);
  expect(history[0].delivered).toBe(true);
  expect(history[1].delivered).toBeUndefined();
});
