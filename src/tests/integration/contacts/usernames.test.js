import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

it('resolves usernames from deep link, checks availability, and updates own username', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001', username: 'alice_one'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003', username: 'carol_user'});
  const news = world.addChannel({title: 'Daily News', creator: carol, username: 'daily_news'});
  world.send(carol.id, news.peer, {text: 'Morning edition'});

  window.location.hash = '#/im?p=@daily_news';
  onTestFinished(() => {
    window.location.hash = '';
  });

  const {user} = await boot({server, accounts: [alice]});

  await server.request('contacts.resolveUsername', (p) => p.username === news.username);
  await user.see('.chat.active .chat-info .peer-title', 'Daily News');

  await user.click('.sidebar-header .btn-menu-toggle');
  await user.see('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-profile-edit"]');
  await user.click('[data-testid="settings-profile-edit"]');

  await user.see('[data-testid="edit-profile-tab"][data-ready="true"]');
  await user.type('[data-testid="edit-profile-username"]', carol.username);
  await server.request('account.checkUsername', (p) => p.username === carol.username);
  await user.see('[data-testid="edit-profile-username-status"]');

  await user.type('[data-testid="edit-profile-username"]', 'alice_next');
  await server.request('account.checkUsername', (p) => p.username === 'alice_next');
  await user.see('[data-testid="edit-profile-username-status"]', 'available');
  await user.click('[data-testid="edit-profile-save"]');
  await server.request('account.updateUsername', (p) => p.username === 'alice_next');
  await user.see('[data-testid="settings-profile-username"]', '@alice_next');
});
