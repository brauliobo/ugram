import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function giftAccount(bundle, world) {
  const {paymentsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/payments.mjs')).href);
  const {giftsWorld} = await import(pathToFileURL(join(bundle.bundleDir, 'node/world/gifts.mjs')).href);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const self = {_: 'peerUser', user_id: alice.id};
  const peer = {_: 'peerUser', user_id: bob.id};
  return {alice, bob, self, peer, gw: giftsWorld(world), pw: paymentsWorld(world)};
}

export async function openGiftPicker(page) {
  await page.locator('#column-left .chatlist-chat', {hasText: 'Bob'}).click();
  await page.locator('.chat.active .topbar .chat-utils > .btn-menu-toggle:last-child').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Send a Gift'}).click();
}
