import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {texts} from '../user';
import {startNewChat} from '../groups/setup';
import {TelegramServer} from '../../telegramApi/server';

it('shows online dots, live status updates, online contact sorting, and user/bot menu gating', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({
    firstName: 'Bob',
    phone: '15550100002',
    status: {_: 'userStatusOnline', expires: world.now + 3600}
  });
  const carol = world.addUser({
    firstName: 'Carol',
    phone: '15550100003',
    status: {_: 'userStatusOffline', was_online: world.now - 600}
  });
  const bot = world.addUser({
    firstName: 'HelperBot',
    username: 'helper_bot',
    bot: true
  });
  world.addContact(alice, bob);
  world.addContact(alice, carol);
  world.send(bob.id, peerUser(alice), {text: 'Hi Alice'});
  world.send(carol.id, peerUser(alice), {text: 'Hey there'});
  world.send(bot.id, peerUser(alice), {text: 'Bot ready'});

  const {user} = await boot({server, accounts: [alice]});

  await user.see('.chatlist-chat:has(.avatar.is-online) .user-title', 'Bob');
  await user.gone('.chatlist-chat:has(.avatar.is-online) .user-title', 'Carol');
  await user.gone('.chatlist-chat:has(.avatar.is-online) .user-title', 'HelperBot');

  carol.status = {_: 'userStatusOnline', expires: world.now + 7200};
  world.publish(alice.id, {
    _: 'updateUserStatus',
    user_id: carol.id,
    status: carol.status
  });
  await user.see('.chatlist-chat:has(.avatar.is-online) .user-title', 'Carol');

  await openChat(user, 'Bob');
  await user.click('.chat.active .chat-utils > .btn-menu-toggle:last-child');
  await user.see('.btn-menu.active .btn-menu-item', 'Send a Gift');
  await user.click('.chat.active .chat-utils > .btn-menu-toggle.menu-open');
  await user.gone('.btn-menu.active');
  await user.click('.chatlist-chat', 'HelperBot');
  await user.see('.chat.active .chat-info .peer-title', 'HelperBot');
  await user.click('.chat.active .chat-utils > .btn-menu-toggle:last-child');
  await user.gone('.btn-menu.active .btn-menu-item', 'Send a Gift');

  await startNewChat(user, 'New Private Chat');
  await user.see('#contacts-container .chatlist-chat', 'Bob');
  await user.see('#contacts-container .chatlist-chat', 'Carol');
  const titles = texts('#contacts-container .chatlist-chat .user-title');
  expect(titles.indexOf('Carol')).toBeLessThan(titles.indexOf('Bob'));
});
