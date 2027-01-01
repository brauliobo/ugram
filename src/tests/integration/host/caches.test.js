import {chatWithBob} from '../chat';

it('clears CacheStorage via Settings -> Data and Storage', async() => {
  const cache = await globalThis.caches.open('cachedFiles');
  await cache.put('/host-caches-probe.bin', new Response(new Uint8Array([1, 2, 3, 4])));
  expect(await cache.match('/host-caches-probe.bin')).toBeDefined();

  const {user} = await chatWithBob();

  await user.click('.sidebar-header .btn-menu-toggle');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-data"]');
  await user.see('[data-testid="storage-quota-clear-files"]');
  await user.click('[data-testid="storage-quota-clear-files"]');
  await user.click('.popup-confirmation .popup-button.primary');

  await user.see('[data-testid="storage-quota-clear-files"]:not([disabled])');
  expect(await (await globalThis.caches.open('cachedFiles')).match('/host-caches-probe.bin')).toBeUndefined();
});
