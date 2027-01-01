import {expect, test} from '../telegram';
import {emojiReaction, enableReactions, reactToMessage, setChatReactions, unreadReactionsCount} from '../../../src/tests/telegramApi/world/reactions';

test('unread reactions button jumps to the older reaction without reading the newer ones it scrolls past', async({page, telegram, boot}) => {
  const alice = telegram.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = telegram.world.addUser({firstName: 'Bob', phone: '15550100002'});
  enableReactions(telegram.world, {
    reactions: [{emoticon: '👍', title: 'Like'}],
    top: ['👍'],
    defaultReaction: '👍'
  });

  const team = telegram.world.addGroup({title: 'Team', creator: alice, members: [bob]});
  setChatReactions(team, {availableReactions: {_: 'chatReactionsAll', pFlags: {}}});

  const filler = (label) => {
    for(let i = 1; i <= 20; i++) {
      telegram.world.send(alice.id, team.peer, {text: `${label} ${i}`});
    }
  };
  const older = telegram.world.send(alice.id, team.peer, {text: 'Older reacted post'}).message;
  filler('Between');
  const newer = telegram.world.send(alice.id, team.peer, {text: 'Newer reacted post'}).message;
  filler('Tail');
  const idFor = (msg) => telegram.world.account(alice.id).messages.find((m) => m.uid === msg.uid).id;
  const bobId = (msg) => telegram.world.account(bob.id).messages.find((m) => m.uid === msg.uid).id;
  reactToMessage(telegram.world, bob.id, team.peer, bobId(older), [emojiReaction('👍')], {unread: true});
  reactToMessage(telegram.world, bob.id, team.peer, bobId(newer), [emojiReaction('👍')], {unread: true});

  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Team'}).click();
  const button = page.locator('.bubbles-go-reaction.is-visible');
  await expect(button.locator('.badge')).toHaveText('2');
  await expect(page.locator('.bubble', {hasText: 'Tail 20'})).toBeVisible();

  const readIds = () => telegram.requestsOf('messages.readMessageContents').flatMap((r) => r.params.id);

  // First click lands on the older reaction and reads only that message.
  await button.click();
  await expect(page.locator('.bubble', {hasText: 'Older reacted post'})).toBeInViewport();
  await expect.poll(readIds).toContain(idFor(older));
  await expect(button.locator('.badge')).toHaveText('1');
  expect(readIds()).not.toContain(idFor(newer));
  expect(telegram.requestsOf('messages.readReactions')).toHaveLength(0);
  expect(unreadReactionsCount(telegram.world, alice.id, team.peer)).toBe(1);

  // Second click goes to the newer one, which is read only now.
  await button.click();
  await expect(page.locator('.bubble', {hasText: 'Newer reacted post'})).toBeInViewport();
  await expect.poll(readIds).toContain(idFor(newer));
  await expect(page.locator('.bubbles-go-reaction.is-visible')).toHaveCount(0);
  expect(unreadReactionsCount(telegram.world, alice.id, team.peer)).toBe(0);
});
