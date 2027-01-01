import {expect, test} from '../telegram';

const peerUser = (user) => ({_: 'peerUser', user_id: user.id});

test('opens an unread chat, shows skeleton only on slow load, scrolls up two pages, and stays pinned at bottom', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = telegram.world.addUser({firstName: 'Carol', phone: '15550100003'});

  telegram.world.send(carol.id, peerUser(alice), {text: 'Quick hello from Carol'});
  const carolMsg = telegram.world.history(alice.id, peerUser(carol))[0];
  telegram.world.read(alice.id, peerUser(carol), carolMsg.id);

  for(let i = 1; i <= 200; ++i) {
    telegram.world.send(bob.id, peerUser(alice), {text: `Msg ${String(i).padStart(3, '0')}`});
  }
  telegram.world.read(alice.id, peerUser(bob), telegram.world.history(alice.id, peerUser(bob))[14].id);

  const historyHold = telegram.hold('messages.getHistory', (params) => params.peer?.user_id === bob.id);
  await boot([alice]);

  // 1. Fast chat open must not show the history skeleton.
  const carolRow = page.locator('.chatlist-chat', {hasText: 'Carol'});
  await carolRow.click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Quick hello from Carol'})).toBeVisible();
  await expect(page.locator('.chat.active .history-skeleton-canvas.is-visible')).toHaveCount(0);

  // 2. Slow chat open shows the skeleton until history arrives, then lands on the unread divider.
  const bobRow = page.locator('.chatlist-chat', {hasText: 'Bob'});
  await expect(bobRow.locator('.dialog-subtitle-badge-unread')).toContainText('14');

  await bobRow.click();
  await expect(page.locator('.chat.active .history-skeleton-canvas.is-visible')).toBeVisible();

  historyHold.release();
  await expect(page.locator('.chat.active .history-skeleton-canvas')).toHaveCount(0);

  const firstUnread = page.locator('.chat.active .bubble.is-first-unread');
  await expect(firstUnread).toBeVisible();
  await expect(firstUnread.locator('.translatable-message')).toContainText('Msg 187');
  await expect.poll(() => page.evaluate(() => {
    const el = document.querySelector('.chat.active .bubble.is-first-unread');
    const c = document.querySelector('.chat.active .bubbles .scrollable');
    if(!el || !c) return false;
    const r = el.getBoundingClientRect();
    const cr = c.getBoundingClientRect();
    return r.top >= cr.top - 10 && r.bottom <= cr.bottom + 10;
  })).toBe(true);

  // 3. Scroll up two pages and check older messages load without jumping the anchor out of view.
  const scrollable = page.locator('.chat.active .bubbles .scrollable');
  const readOldestMid = () => page.evaluate(() => {
    const mids = [...document.querySelectorAll('.chat.active .bubbles .bubble[data-mid]')]
      .map((el) => Number(el.dataset.mid))
      .filter((mid) => Number.isFinite(mid) && mid > 0);
    return mids.length ? Math.min(...mids) : Infinity;
  });

  // Let initial history + unread mount and read cursor settle before scrolling up two pages.
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Msg 200'})).toBeVisible();
  await expect.poll(async() => scrollable.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect.poll(() =>
    telegram.requestsOf('messages.readHistory').filter((r) => r.params.peer?.user_id === bob.id).length
  ).toBeGreaterThan(0);

  const scrollUpPage = async() => {
    const prevRequests = telegram.requestsOf('messages.getHistory').filter((r) => r.params.peer?.user_id === bob.id).length;
    const oldestBefore = await readOldestMid();
    await scrollable.evaluate((el) => {
      el.scrollTop = 0;
      el.dispatchEvent(new Event('scroll'));
    });
    const anchorTopBefore = await page.evaluate((mid) => {
      const container = document.querySelector('.chat.active .bubbles .scrollable');
      const el = container.querySelector(`.bubble[data-mid="${mid}"]`);
      return el ? el.getBoundingClientRect().top - container.getBoundingClientRect().top : null;
    }, oldestBefore);
    expect(anchorTopBefore).not.toBeNull();

    await expect.poll(() =>
      telegram.requestsOf('messages.getHistory').filter((r) => r.params.peer?.user_id === bob.id).length
    ).toBeGreaterThan(prevRequests);
    await expect.poll(readOldestMid).toBeLessThan(oldestBefore);

    const anchorAfter = await page.evaluate((mid) => {
      const container = document.querySelector('.chat.active .bubbles .scrollable');
      const el = container.querySelector(`.bubble[data-mid="${mid}"]`);
      if(!el) return null;
      return {
        scrollTop: container.scrollTop,
        top: el.getBoundingClientRect().top - container.getBoundingClientRect().top
      };
    }, oldestBefore);
    expect(anchorAfter).not.toBeNull();
    expect(anchorAfter.scrollTop).toBeGreaterThan(0);
    expect(Math.abs(anchorAfter.top - anchorTopBefore)).toBeLessThan(120);
  };

  await scrollUpPage();
  await scrollUpPage();

  // 4. Jump to bottom and verify incoming messages keep the chat pinned to the bottom.
  const distanceFromBottom = () => scrollable.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  const goDown = page.locator('.chat.active .bubbles-go-down');
  await expect(goDown).toBeVisible();
  await goDown.click();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Msg 200'})).toBeVisible();

  await expect.poll(distanceFromBottom).toBeLessThanOrEqual(2);

  const device = telegram.device(bob);
  const live = device.send(alice, 'Live bottom message');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Live bottom message'})).toBeVisible();
  await expect.poll(distanceFromBottom).toBeLessThanOrEqual(2);

  device.edit(alice, live.id, 'Progress update\n'.repeat(10) + 'Update complete');
  await expect(page.locator('.chat.active .translatable-message', {hasText: 'Update complete'})).toBeVisible();
  await expect.poll(distanceFromBottom).toBeLessThanOrEqual(2);
});
