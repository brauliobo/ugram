import {aliceWithContacts, openDialog} from '../groups/setup';

it('shows the online count of a large group in its header', async() => {
  const {server, user, hall} = await aliceWithContacts((world, {alice}) => {
    const members = Array.from({length: 101}, (_, i) => world.addUser({firstName: 'Guest ' + i, phone: String(15550200000 + i)}));
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members});
    return {hall};
  });
  await openDialog(user, 'Town hall');
  await user.see('.chat.active .chat-info', '102 online');
  expect((await server.request('messages.getOnlines')).params.peer.channel_id).toBe(hall.id);
});
