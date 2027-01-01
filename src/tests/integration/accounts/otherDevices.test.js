import {chatWithBob} from '../chat';

it('terminates all other sessions while retaining the current device', async() => {
  const {server, user} = await chatWithBob((world, alice) => {
    world.account(alice.id).authorizations = [
      {hash: 42, device_model: 'Laptop'},
      {hash: 0, pFlags: {current: true}, device_model: 'Current browser'},
      {hash: 43, device_model: 'Tablet'}
    ];
  });
  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid=settings-row-active-sessions]', '3');
  const others = '[data-testid=active-sessions-other-section]';
  await user.see(others, 'Laptop');
  await user.see(others, 'Tablet');
  await user.click('[data-testid=active-sessions-terminate-all]');
  await user.see('[data-testid=active-sessions-terminate-all-dialog]');
  expect(server.requestsOf('auth.resetAuthorizations')).toHaveLength(0);
  await user.click('[data-testid=active-sessions-terminate-all-dialog-confirm]');
  await server.request('auth.resetAuthorizations');
  await user.gone(others);
  await user.see('[data-testid=active-sessions-current-section]', 'Current browser');
});
