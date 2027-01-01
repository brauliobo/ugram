import {expect, test} from '../telegram';
import {addTopic} from '../../../src/tests/telegramApi/world/topics';
import {pinMessage} from '../../../src/tests/telegramApi/world/pins';

test('steps through pins, unpins all and shows only the current topic’s pins', async({page, telegram, boot}) => {
  const {world} = telegram;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  const lounge = world.addSupergroup({title: 'Pinned Lounge', creator: alice, members: [bob]});
  world.send(alice.id, lounge.peer, {text: 'First notice'});
  world.send(alice.id, lounge.peer, {text: 'Second notice'});
  world.send(bob.id, lounge.peer, {text: 'Latest chatter'});

  const forum = world.addSupergroup({title: 'Forum Pins', creator: alice, members: [bob], forum: true});
  const topicPin = world.send(alice.id, forum.peer, {text: 'General announcement'}).message;
  pinMessage(world, alice.id, forum.peer, topicPin.id);
  const {topic: casualTopic} = addTopic(world, forum, {title: 'Casual', creator: alice});
  world.send(alice.id, forum.peer, {text: 'Casual talk', topicId: casualTopic.id});

  await boot([alice]);
  const chat = page.locator('.chat.active');
  const plate = chat.locator('.pinned-message:not(.hide)');
  const subtitle = plate.locator('.pinned-message-subtitle');
  const dialog = (name) => page.locator('.chatlist-chat', {hasText: name});
  const bubble = (text) => chat.locator('.bubble .translatable-message', {hasText: text});
  const confirm = (name) => page.locator('.popup-peer.active').getByRole('button', {name, exact: true}).click();

  await dialog('Pinned Lounge').click();
  for(const text of ['First notice', 'Second notice']) {
    await bubble(text).click({button: 'right'});
    await page.locator('.chat-contextmenu.active .btn-menu-item', {hasText: 'Pin'}).click();
    await confirm('Pin');
    await expect(subtitle).toContainText('First notice');
  }
  await expect(plate).toHaveClass(/is-many/);
  expect(telegram.requestsOf('messages.updatePinnedMessage')).toHaveLength(2);

  for(const text of ['Second notice', 'First notice']) {
    await plate.locator('.pinned-message-wrapper').click();
    await expect(subtitle).toContainText(text);
  }

  await plate.locator('.pinned-message-menu').click();
  await page.locator('.btn-menu.active .btn-menu-item', {hasText: 'Pinned Messages'}).click();
  await expect(chat.locator('.topbar')).toContainText('2 Pinned Messages');
  await expect(bubble('First notice')).toBeVisible();
  await expect(bubble('Second notice')).toBeVisible();
  await chat.locator('.chat-input-plate-button', {hasText: 'Unpin All Messages'}).click();
  await confirm('Unpin');
  await telegram.request('messages.unpinAllMessages');
  await expect(plate).toHaveCount(0);
  expect(telegram.requestsOf('messages.unpinAllMessages')).toHaveLength(1);
  expect(world.history(alice.id, lounge.peer).some((message) => message.pinned)).toBe(false);

  await dialog('Forum Pins').click();
  const topic = (name) => page.locator('.chatlist-chat[data-thread-id]', {hasText: name});
  await topic('General').click();
  await expect(subtitle).toContainText('General announcement');
  await topic('Casual').click();
  await expect(bubble('Casual talk')).toBeVisible();
  await expect(plate).toHaveCount(0);
});
