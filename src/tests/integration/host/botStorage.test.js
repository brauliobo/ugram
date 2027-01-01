import {chatWithBob} from '../chat';

it('persists Mini App device and internal storage through host.botStorage', async() => {
  const {bob, host} = await chatWithBob();

  expect(await host.botStorage.set(bob.id, 'theme', 'dark')).toBeNull();
  expect(await host.botStorage.get(bob.id, 'theme')).toBe('dark');
  await host.botStorage.clear(bob.id);
  expect(await host.botStorage.get(bob.id, 'theme')).toBeUndefined();

  await host.botStorage.setInternal(bob.id, 'locationPermission', 'true');
  expect(await host.botStorage.getInternal(bob.id, 'locationPermission')).toBe('true');
});
