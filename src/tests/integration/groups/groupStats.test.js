import {aliceWithContacts, openDialog, openEditModal} from './setup';

it('opens group statistics and loads the message chart for the selected group', async() => {
  const {server, user, hall} = await aliceWithContacts((world, {alice, bob}) => {
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]});
    for(let i = 1; i <= 12; i++) world.send(bob.id, hall.peer, {text: `Report ${i}`});
    return {hall};
  });
  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-statistics"]');
  await user.see('.statistics-overview-item', '12');
  const stats = await server.request('stats.getMegagroupStats');
  expect(stats.params.channel.channel_id).toBe(hall.id);
  await server.request('stats.loadAsyncGraph');
  await user.see('.statistics-chart[data-graph="messages_graph"] canvas');
});
