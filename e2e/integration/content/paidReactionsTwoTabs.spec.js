import {expect, test} from '../telegram';
import {emojiReaction, enableReactions, reactToMessage, setChatReactions, setStarsBalance} from '../../../src/tests/telegramApi/world/reactions';

test('M19a browser: keeps unsent paid reaction preview in its own tab and shows committed amount in a second tab', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  setStarsBalance(telegram.world, alice.id, 5);

  enableReactions(telegram.world, {
    reactions: [{emoticon: '🔥', title: 'Fire'}],
    top: ['🔥'],
    defaultReaction: '🔥'
  });

  const channel = telegram.world.addChannel({title: 'PaidNews', creator: bob, members: [alice]});
  setChatReactions(channel, {
    availableReactions: {_: 'chatReactionsAll', pFlags: {}},
    paidReactionsAvailable: true
  });
  const post = telegram.world.send(bob.id, channel.peer, {text: 'Support post'}).message;
  reactToMessage(telegram.world, bob.id, channel.peer, post.id, [emojiReaction('🔥')]);

  const appUrl = await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'PaidNews'}).click();
  const page1Bubble = page.locator('.bubble', {hasText: 'Support post'});
  const page1PaidPill = page1Bubble.locator('reaction-element.is-paid');
  await expect(page1PaidPill).toBeVisible();

  const page2 = await page.context().newPage();
  page2.on('pageerror', (error) => telegram.fail(error));
  await page2.goto(appUrl);
  await expect(page2.locator('#ugram-cold-shell')).toHaveCount(0);
  await page2.locator('#page-chats .chatlist-chat', {hasText: 'PaidNews'}).click();
  const page2Bubble = page2.locator('.bubble', {hasText: 'Support post'});
  const page2PaidPill = page2Bubble.locator('reaction-element.is-paid');
  await expect(page2PaidPill).toBeVisible();

  // Stage +2 in tab 1 -> preview shows in tab 1 only, NOT in tab 2.
  await page1PaidPill.click();
  await page1PaidPill.click();
  await expect(page.locator('.paid-reaction-tooltip')).toContainText('2');
  await expect(page1PaidPill).toHaveClass(/effect-active/);
  await expect(page2PaidPill).not.toHaveClass(/effect-active/);
  await expect(page2PaidPill).not.toContainText('2');
  expect(telegram.requestsOf('messages.sendPaidReaction')).toHaveLength(0);

  // Once tab 1's timer commits, both tabs show the committed paid reaction (2).
  await expect(page1PaidPill).toHaveClass(/is-chosen/, {timeout: 15000});
  await expect(page1PaidPill).toContainText('2');
  await expect(page2PaidPill).toContainText('2');
  expect(telegram.requestsOf('messages.sendPaidReaction')).toHaveLength(1);
});
