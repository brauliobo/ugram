import {expect, test} from '../telegram';
import {setPinned, setDialogFilter} from '../../../src/tests/telegramApi/world/chatlist';
import {peerUser} from '../../../src/tests/telegramApi/world/entities';

test.use({hasTouch: true, viewport: {width: 390, height: 844}});

test('drags a pinned chat with a mouse and moves it back by touch', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  for(const contact of [carol, bob]) {
    world.addContact(alice, contact);
    telegram.device(alice).send(contact, 'See you soon');
    setPinned(world, alice.id, peerUser(contact.id), true, {notify: false});
  }
  setDialogFilter(world, alice.id, 2, {title: 'Friends', color: 2, pFlags: {contacts: true}}, {notify: false});
  world.account(alice.id).filterTagsEnabled = true;
  await boot([alice]);
  const row = (id) => page.locator(`#folders-container .active .chatlist-chat[data-peer-id="${id}"]`).first();
  await expect(row(bob.id).locator('.dialog-folder-tag')).toHaveText('Friends');
  const handle = row(bob.id).locator('.pin-handle');
  await expect(handle).toBeVisible();
  await handle.hover();
  const distance = (await row(carol.id).boundingBox()).y - (await row(bob.id).boundingBox()).y;
  const box = await handle.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + distance, {steps: 5});
  await page.mouse.up();
  const position = () => row(bob.id).evaluate((el) => parseFloat(el.style.top));
  await expect.poll(position).toBeGreaterThan(0);
  const client = await page.context().newCDPSession(page);
  const touch = (type, touchPoints) => client.send('Input.dispatchTouchEvent', {type, touchPoints});
  await touch('touchStart', [{x, y: y + distance}]);
  await touch('touchMove', [{x, y}]);
  await touch('touchEnd', []);
  await expect.poll(position).toBe(0);
  const orders = telegram.requestsOf('messages.reorderPinnedDialogs');
  expect(orders.map(({params}) => params.order[0].peer.user_id)).toEqual([carol.id, bob.id]);
});
