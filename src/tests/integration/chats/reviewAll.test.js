import {aliceWithContacts, openDialog, openEditModal} from '../groups/setup';
import {addJoinRequest, exportInvite} from '../../telegramApi/world/invites';

it('refreshes the selected link and approves only its pending requests', async() => {
  const {user, server, hall, invite, bob, carol} = await aliceWithContacts((world, {alice, bob, carol}) => {
    const hall = world.addSupergroup({title: 'Town hall', creator: alice});
    exportInvite(world, hall, alice.id, {permanent: true});
    const invite = exportInvite(world, hall, alice.id, {title: 'Visitors', requestNeeded: true});
    addJoinRequest(world, hall, carol.id);
    world.send(alice.id, hall.peer, {text: 'Welcome'});
    return {hall, invite};
  });
  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.click('[data-testid="edit-peer-invite-links"]');
  const link = invite.view().link;
  const row = `[data-testid="chat-invite-link-row-${link}"]`;
  await user.see(row);
  addJoinRequest(server.world, hall, bob.id, {invite});
  await user.click(row);
  await user.see(`[data-testid="chat-invite-importer-${bob.id}"]`);
  expect((await server.request('messages.getExportedChatInvite')).params.link).toBe(link);
  await user.click('[data-testid="approve-all"]');
  await user.click('.popup-confirmation button', 'Approve all');
  const request = await server.request('messages.hideAllChatJoinRequests');
  expect(request.params.link).toBe(link);
  expect(request.params.pFlags.approved).toBe(true);
  await user.gone('[data-testid="approve-all"]');
  await user.see('[data-testid="chat-invite-link-tab"] .ds-section-header', '0 join requests');
  expect(hall.members.has(bob.id)).toBe(true);
  expect(hall.requests.map((entry) => entry.userId)).toEqual([carol.id]);
});
