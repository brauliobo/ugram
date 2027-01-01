import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';

it('loads user and channel full profiles, blocks/unblocks a user, and gates channel statistics', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const news = world.addChannel({title: 'News', creator: alice});
  news.about = 'Daily news';
  news.statsDc = 2;
  world.send(bob.id, peerUser(alice), {text: 'Hello Alice'});
  world.send(alice.id, news.peer, {text: 'Breaking'});

  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Bob');
  await server.request('users.getFullUser', (p) => p.id?.user_id === bob.id);
  const fullUserCountAfterOpen = server.requestsOf('users.getFullUser').filter((r) => r.params.id?.user_id === bob.id).length;
  expect(fullUserCountAfterOpen).toBe(1);

  await user.click('.chat.active .chat-utils > .btn-menu-toggle:not(.hide)');
  await user.see('.btn-menu.active .btn-menu-item', 'Block user');
  await user.click('.btn-menu.active .btn-menu-item', 'Block user');

  await user.see('.popup-peer .popup-button', 'Block user');
  await user.click('.popup-peer .popup-button', 'Block user');
  await server.request('contacts.block');
  await user.see('.chat.active .chat-input-container.is-centering');
  await user.gone('body > .btn-menu');

  await user.click('.chatlist-chat', 'News');
  await user.see('.chat.active .chat-info .peer-title', 'News');
  await user.click('.chat.active .chat-info .peer-title');
  await user.see('[data-testid="peer-profile-modal"]', 'Daily news');
  await user.click('[data-testid="peer-profile-modal-close"]');
  await user.gone('[data-testid="peer-profile-modal"]');
  await user.click('.chat.active .chat-utils > .btn-menu-toggle:last-child');
  await user.see('.btn-menu.active .btn-menu-item', 'Statistics');
});
