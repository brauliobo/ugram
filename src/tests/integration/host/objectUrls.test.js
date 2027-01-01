import {chatWithBob} from '../chat';

it('creates, pins, touches and releases shared object URLs through host.objectUrls', async() => {
  await chatWithBob();
  const {default: host} = await import('@/host');
  const {pinObjectURL, touchSharedObjectURL} = await import('@helpers/objectUrl');

  const updates = [];
  const off = host.objectUrls.onUpdated((update) => updates.push(update));

  const owner = 'bg:test';
  const url = await host.objectUrls.create({blob: new Blob(['hello'], {type: 'text/plain'}), owner});
  expect(url).toMatch(/^blob:/);

  const unpin = pinObjectURL(url);
  touchSharedObjectURL(url);
  host.objectUrls.set({owner, url});
  await Promise.resolve();

  host.objectUrls.release({owner, url});
  unpin();
  off();
  expect(updates).toEqual([]);
});
