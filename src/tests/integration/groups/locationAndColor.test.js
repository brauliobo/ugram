import {aliceWithContacts, openDialog, openEditModal} from './setup';

it('validates a group location and saves the address and name colour', async() => {
  const {server, user, hall} = await aliceWithContacts((world, {alice, bob}) => ({
    hall: world.addSupergroup({title: 'Town hall', creator: alice, members: [bob]})
  }));
  await openDialog(user, 'Town hall');
  await openEditModal(user);
  await user.type('[data-testid="edit-peer-location-address"]', 'Market square');
  await user.type('[data-testid="edit-peer-location-latitude"]', '91');
  await user.type('[data-testid="edit-peer-location-longitude"]', '12.5');
  await user.see('[data-testid="edit-peer-location-invalid"]');
  await user.see('[data-testid="edit-peer-save"][disabled]');
  await user.type('[data-testid="edit-peer-location-latitude"]', '24.5');
  await user.click('[data-testid="edit-peer-appearance"]');
  await user.click('[data-testid="peer-color-swatch-3"]');
  await user.click('[data-testid="edit-peer-save"]:not([disabled])');
  await user.gone('[data-testid="edit-peer-modal"]');
  const location = await server.request('channels.editLocation');
  expect(location.params).toMatchObject({
    channel: {channel_id: hall.id}, address: 'Market square', geo_point: {lat: 24.5, long: 12.5}
  });
  const color = await server.request('channels.updateColor');
  expect(color.params).toMatchObject({channel: {channel_id: hall.id}, color: 3});
  await openEditModal(user);
  expect((await user.see('[data-testid="edit-peer-location-address"]')).value).toBe('Market square');
  await user.click('[data-testid="edit-peer-appearance"]');
  await user.see('[data-testid="peer-color-swatch-3"].is-active');
  await user.click('[data-testid="edit-peer-location-clear"]');
  await user.click('[data-testid="edit-peer-save"]:not([disabled])');
  await user.gone('[data-testid="edit-peer-modal"]');
  expect(server.requestsOf('channels.editLocation')[1].params).toMatchObject({
    channel: {channel_id: hall.id}, address: '', geo_point: {_: 'inputGeoPointEmpty'}
  });
});
