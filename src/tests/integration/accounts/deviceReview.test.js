import {chatWithBob} from '../chat';
import {unixTime} from '../../telegramApi/world/login';

it('confirms a recognized login and keeps a disputed login visible until termination succeeds', async() => {
  const {server, alice, user} = await chatWithBob((world, alice) => {
    world.account(alice.id).authorizations = [{hash: 0, pFlags: {current: true}}];
  });
  await user.see('.chatlist-chat', 'Bob');
  const {world} = server;
  const notice = '[data-testid=new-authorization]';
  const login = async(hash, device) => {
    const date = unixTime();
    const pFlags = {unconfirmed: true};
    world.account(alice.id).authorizations.push({hash, pFlags, device_model: device, date_created: date});
    world.publish(alice.id, {_: 'updateNewAuthorization', pFlags, hash, device, date, location: 'US'});
    await user.see(notice, device);
  };
  await login(111, 'Laptop');
  await user.click('.new-auth-action:not([disabled])', 'Yes');
  const {params} = await server.request('account.changeAuthorizationSettings');
  expect(String(params.hash)).toBe('111');
  expect(params.pFlags.confirmed).toBe(true);
  await user.gone(notice);
  await user.see('.toast', 'New Login Allowed');
  await user.press('body', 'Escape');
  await user.gone('.toast.is-visible');

  await login(222, 'Tablet');
  server.failNext('account.resetAuthorization', 'FRESH_RESET_AUTHORISATION_FORBIDDEN');
  await user.click('.new-auth-action:not([disabled])', 'No');
  await user.see('.toast', 'terminate older sessions');
  await user.see(notice, 'Tablet');
  await user.press('body', 'Escape');
  await user.gone('.toast.is-visible');
  await user.click('.new-auth-action:not([disabled])', 'No');
  await user.see('[data-testid=authorization-prevented-popup]', 'Tablet');
  await user.gone(notice);
  expect(server.requestsOf('account.resetAuthorization').map(({params}) => String(params.hash))).toEqual(['222', '222']);
});
