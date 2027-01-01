import {chatWithBob} from '../chat';

it('drops legacy media and obsolete build caches when opening Settings', async() => {
  const cache = await globalThis.caches.open('cachedFiles');
  await cache.put('/host-caches-probe.bin', new Response(new Uint8Array([1, 2, 3, 4])));
  expect(await cache.match('/host-caches-probe.bin')).toBeDefined();

  await globalThis.caches.open('old-build');
  await globalThis.caches.open('app-build-android-123abcd');
  const {user} = await chatWithBob();

  await user.click('.sidebar-header .btn-menu-toggle');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-data"]');
  await user.see('[data-testid="storage-quota-clear-files"]');
  expect(await globalThis.caches.keys()).toEqual(['app-build-android-123abcd']);
});
