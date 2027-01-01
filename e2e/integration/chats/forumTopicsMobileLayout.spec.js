import {expect, test} from '../telegram';
import {addTopic} from '../../../src/tests/telegramApi/world/topics';

test.use({viewport: {width: 390, height: 844}});

test('switching forum topics keeps the chat in place on a narrow screen', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const forum = world.addSupergroup({title: 'Book Club', creator: alice, members: [bob], forum: true});
  world.send(bob.id, forum.peer, {text: 'General chatter'});
  for(let i = 1; i <= 12; ++i) {
    const {topic} = addTopic(world, forum, {title: `Shelf number ${i}`, creator: alice});
    world.send(bob.id, forum.peer, {text: `Book ${i}`, topicId: topic.id});
  }

  await boot([alice]);
  await page.locator('.chatlist-chat', {hasText: 'Book Club'}).click();
  await page.locator('.chatlist-chat[data-thread-id]', {has: page.getByText('Shelf number 12', {exact: true})}).click();
  const chat = page.locator('.chat.active');
  const oldestTab = chat.locator('[data-topic-id]', {has: page.getByText('Shelf number 1', {exact: true})});
  await oldestTab.click();
  await expect(chat.locator('.bubble', {has: page.getByText('Book 1', {exact: true})})).toBeVisible();
  await expect(oldestTab).toHaveClass(/isActive/);

  const parked = page.locator('.chat.is-warm-parked');
  await expect(parked).toHaveCount(1);
  await parked.evaluate((el) => el.scrollIntoView({inline: 'nearest'}));

  await expect(page.locator('#column-center')).toHaveJSProperty('scrollLeft', 0);
  await expect.poll(async() => (await chat.boundingBox()).x).toBe(0);
});
