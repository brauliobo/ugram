import {installServiceWorker} from '../../fakes/serviceWorker';
import {installPush} from '../../fakes/push';
import {chatWithBob} from '../chat';
import {until} from '../user';

it('registers and unregisters WebPush device when toggling notifications in Settings', async() => {
  const sw = installServiceWorker();
  await installPush(sw);

  const {server, user, alice} = await chatWithBob();

  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-notifications"]');
  await user.see('[data-testid="notifications-settings"][data-ready="true"]');

  await user.click('[data-testid="notifications-enable"]');
  const registered = await until(server, 'account.registerDevice', () => server.requestsOf('account.registerDevice')[0]);
  expect(registered.params.token_type).toBe(10);
  expect(registered.params.other_uids.map(Number)).toEqual([alice.id]);
  expect(server.world.devices.get(registered.session.authKey).size).toBe(1);

  await user.see('[data-testid="notifications-push"]:not([disabled])');
  await user.click('[data-testid="notifications-push"]');
  const unregistered = await until(server, 'account.unregisterDevice', () => server.requestsOf('account.unregisterDevice')[0]);
  expect(unregistered.params.token_type).toBe(10);
  expect(server.world.devices.get(registered.session.authKey).size).toBe(0);

  await user.click('[data-testid="notifications-push"]');
  const reregistered = await until(server, 'second account.registerDevice', () => server.requestsOf('account.registerDevice')[1]);
  expect(reregistered.params.token_type).toBe(10);
  expect(server.world.devices.get(registered.session.authKey).size).toBe(1);
});
