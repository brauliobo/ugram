import {deleteChannelMessages} from '../../telegramApi/world/adminLog';
import {aliceWithContacts, openDialog, openEditModal} from '../groups/setup';

it('reports a message removed by the anti-spam filter from Recent Actions', async() => {
  const {server, user, hall, removed} = await aliceWithContacts((world, {alice, bob, carol}) => {
    world.appConfig = {telegram_antispam_user_id: bob.id};
    const hall = world.addSupergroup({title: 'Town hall', creator: alice, members: [bob, carol]});
    const removed = world.send(carol.id, hall.peer, {text: 'Library hours'}).message;
    deleteChannelMessages(world, hall, bob.id, [removed.id]);
    world.send(alice.id, hall.peer, {text: 'Welcome'});
    return {hall, removed};
  });
  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-recent-actions"]');
  await user.click('[data-testid="report-removal"]');
  await user.see('.toast', 'Reported as incorrectly removed');
  const {params} = await server.request('channels.reportAntiSpamFalsePositive');
  expect(params.channel.channel_id).toBe(hall.id);
  expect(params.msg_id).toBe(removed.id);
  expect(hall.reportedRemovals.has(removed.id)).toBe(true);
});
