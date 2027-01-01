import {chatWithBob} from '../chat';

it('registers and unregisters WebPush devices and delivers notificationBuild events via host.push', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  const {default: host, HOST_EVENTS} = await import('@/host');

  await user.see('.chatlist-chat .dialog-subtitle', 'Hello Alice');
  expect(await host.push.isRegistered()).toBe(false);

  const tokenData = {
    tokenType: 10,
    tokenValue: JSON.stringify({endpoint: 'https://push.example/test', keys: {p256dh: 'a', auth: 'b'}})
  };
  await host.push.registerDevice(tokenData);
  const regReqs = server.requestsOf('account.registerDevice');
  expect(regReqs).toHaveLength(1);
  expect(regReqs[0].params.token_type).toBe(10);
  expect(regReqs[0].params.other_uids.map(Number)).toEqual([alice.id]);
  expect(await host.push.isRegistered()).toBe(true);

  const notified = new Promise((resolve) => {
    const off = host.events.on(HOST_EVENTS.NOTIFICATION_COUNT_UPDATE, () => {
      off();
      resolve();
    });
  });
  await server.device(bob).send(alice, 'Ping for push');
  await notified;
  await user.see('.chatlist-chat .dialog-subtitle', 'Ping for push');

  await host.push.unregisterDevice(tokenData);
  const unregReqs = server.requestsOf('account.unregisterDevice');
  expect(unregReqs).toHaveLength(1);
  expect(unregReqs[0].params.token_type).toBe(10);
  expect(await host.push.isRegistered()).toBe(false);
});
