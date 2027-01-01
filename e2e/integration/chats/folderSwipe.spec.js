import {expect, test} from '../telegram';
import {setDialogFilter} from '../../../src/tests/telegramApi/world/chatlist';

test.use({hasTouch: true, viewport: {width: 390, height: 844}});

test('folder pages follow the first horizontal move and settle on release', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  for(let i = 0; i < 18; i++) {
    const contact = world.addUser({firstName: 'Contact ' + i, phone: String(15550100100 + i)});
    telegram.device(alice).send(contact, 'Welcome');
  }
  world.addContact(alice, bob);
  telegram.device(alice).send(bob, 'Hello');
  setDialogFilter(world, alice.id, 2, {title: 'Friends', pFlags: {contacts: true}}, {notify: false});
  await boot([alice]);
  const tab = (id) => page.locator(`#folders-tabs [data-filter-id="${id}"]`);
  await expect(tab(2)).toBeVisible();
  const panes = page.locator('#folders-container > .folders-scrollable');
  const bobRow = (pane) => pane.locator('.chatlist-chat', {hasText: 'Bob'});
  const client = await page.context().newCDPSession(page);
  const touch = (type, dx = 0, dy = 0) => client.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{x: 195 + dx, y: 420 + dy}]
  });
  for(const [index, direction, id] of [[0, -1, 2], [1, 1, 0]]) {
    const current = panes.nth(index);
    const offset = async() => (await current.boundingBox()).x;
    await expect(bobRow(current)).toBeVisible();
    await expect(current.locator('.dialogs-placeholder-canvas')).toBeHidden();
    await touch('touchStart');
    await touch('touchMove', direction * 3);
    await expect.poll(offset).toBe(direction * 3);
    const next = panes.nth(1 - index);
    const width = (await current.boundingBox()).width;
    await expect.poll(async() => (await next.boundingBox()).x).toBe(direction * (3 - width));
    await touch('touchEnd');
    await expect.poll(offset).toBe(0);
    await touch('touchStart');
    await touch('touchMove', direction * 80);
    await expect.poll(offset).toBe(direction * 80);
    await touch('touchCancel');
    await expect.poll(offset).toBe(0);
    await touch('touchStart');
    await touch('touchMove', direction * 95);
    await expect.poll(offset).toBe(direction * 95);
    await touch('touchEnd');
    await expect(tab(id)).toHaveClass(/active/);
    await expect(current).toBeHidden();
    await expect.poll(async() => (await next.boundingBox()).x).toBe(0);
  }
  const scroll = await panes.first().evaluateHandle((pane) => ({
    finished: new Promise((resolve) => pane.addEventListener('scrollend', () => resolve(pane.scrollTop), {once: true}))
  }));
  await touch('touchStart');
  await touch('touchMove', -3, -120);
  await touch('touchEnd');
  expect(await scroll.evaluate(({finished}) => finished)).toBeGreaterThan(0);
  await expect(tab(0)).toHaveClass(/active/);
  await tab(2).tap();
  await expect(panes.first()).toBeHidden();
  await bobRow(panes.nth(1)).tap();
  await expect(page.locator('.chat.active .bubble', {hasText: 'Hello'})).toBeVisible();
});
