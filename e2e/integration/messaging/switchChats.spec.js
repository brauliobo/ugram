import {expect, test} from '../telegram';
import {pinMessage} from '../../../src/tests/telegramApi/world/pins';

const peerUser = (user) => ({_: 'peerUser', user_id: user.id});

test('switches quickly between cold and visited chats keeping header, pinned plate, bubbles and input aligned', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = telegram.world.addUser({firstName: 'Carol', phone: '15550100003'});

  telegram.world.send(bob.id, peerUser(alice), {text: 'Bob hello'});
  telegram.world.send(carol.id, peerUser(alice), {text: 'Carol hello'});

  const team = telegram.world.addSupergroup({title: 'Design Team', creator: alice, members: [bob]});
  const teamSent = telegram.world.send(alice.id, team.peer, {text: 'Design pinned notice'});
  pinMessage(telegram.world, alice.id, team.peer, teamSent.message.id);

  const carolHold = telegram.hold('messages.getHistory', (params) => params.peer?.user_id === carol.id);
  await boot([alice]);

  const activeTitle = page.locator('.chat.active .topbar .peer-title');
  const activeInput = page.locator('.chat.active .input-message-input[data-peer-id]');
  const activePinned = page.locator('.chat.active .pinned-message');

  // 1. Open Bob first (cold).
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(activeTitle).toHaveText('Bob');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Bob hello'})).toBeVisible();
  await expect(activeInput).toHaveAttribute('data-peer-id', String(bob.id));
  await expect(activePinned).toBeHidden();

  // 2. Switch to Carol while Carol's history is slow: active chat stays valid without leaking Carol's content early.
  await page.locator('.chatlist-chat', {hasText: 'Carol'}).click();
  await expect(page.locator('.chat.active')).toHaveCount(1);
  carolHold.release();

  await expect(activeTitle).toHaveText('Carol');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Carol hello'})).toBeVisible();
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Bob hello'})).toHaveCount(0);
  await expect(activeInput).toHaveAttribute('data-peer-id', String(carol.id));
  await expect(activePinned).toBeHidden();

  // Leave an unsent draft in Carol before switching away.
  await activeInput.click();
  await activeInput.fill('Draft for Carol');

  // 3. Switch to Design Team supergroup and check its pinned plate and peer input.
  await page.locator('.chatlist-chat', {hasText: 'Design Team'}).click();
  await expect(activeTitle).toHaveText('Design Team');
  await expect(activePinned).toBeVisible();
  await expect(activePinned).toContainText('Design pinned notice');
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Design pinned notice'})).toBeVisible();
  await expect(activeInput).toHaveAttribute('data-peer-id', String(-team.id));

  // 4. Switch quickly back to Bob (already visited): instant paint, no skeleton, no leaked pinned plate or draft, and no repeated fetches.
  const bobHistoryBefore = telegram.requestsOf('messages.getHistory').filter((r) => r.params.peer?.user_id === bob.id).length;
  const bobFullBefore = telegram.requestsOf('users.getFullUser').filter((r) => r.params.id?.user_id === bob.id).length;
  await page.locator('.chatlist-chat', {hasText: 'Bob'}).click();
  await expect(activeTitle).toHaveText('Bob');
  await expect(page.locator('.chat.active .history-skeleton-canvas.is-visible')).toHaveCount(0);
  await expect(page.locator('.chat.active .bubble .translatable-message', {hasText: 'Bob hello'})).toBeVisible();
  await expect(activePinned).toBeHidden();
  await expect(activeInput).toHaveAttribute('data-peer-id', String(bob.id));
  await expect(activeInput).toHaveText('');
  expect(telegram.requestsOf('messages.getHistory').filter((r) => r.params.peer?.user_id === bob.id).length).toBe(bobHistoryBefore);
  expect(telegram.requestsOf('users.getFullUser').filter((r) => r.params.id?.user_id === bob.id).length).toBe(bobFullBefore);

  // 5. Switch back to Carol and verify Carol's draft belongs to Carol.
  await page.locator('.chatlist-chat', {hasText: 'Carol'}).click();
  await expect(activeTitle).toHaveText('Carol');
  await expect(activeInput).toHaveAttribute('data-peer-id', String(carol.id));
  await expect(activeInput).toContainText('Draft for Carol');
});
