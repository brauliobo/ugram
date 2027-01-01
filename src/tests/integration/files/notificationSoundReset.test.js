import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {until} from '../user';
import {installBrowserNotification} from '../../fakes/notification';

it('resets per-peer notification sound state after reading and keeps numeric peer tags across peer types', async() => {
  installBrowserNotification('granted');
  const server = new TelegramServer();
  const {world} = server;
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const club = world.addGroup({title: 'Book club', creator: carol, members: [alice]});
  const news = world.addChannel({title: 'News channel', creator: carol, members: [alice]});

  world.send(bob.id, peerUser(alice), {text: 'Hi Alice'});
  world.read(alice.id, peerUser(bob));
  world.send(carol.id, club.peer, {text: 'Group hi'});
  world.read(alice.id, club.peer);
  world.send(carol.id, news.peer, {text: 'Channel post'});
  world.read(alice.id, news.peer);

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Hi Alice');

  // Enable notification sound in Settings -> Notifications.
  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-notifications"]');
  await user.see('[data-testid="notifications-settings"][data-ready="true"]');
  await user.click('[data-testid="notifications-sound-toggle"]');
  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');
  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');

  // Blur the window so incoming messages notify instead of auto-reading.
  const origHasFocus = document.hasFocus;
  document.hasFocus = () => false;
  try {
    window.dispatchEvent(new Event('blur'));

    server.device(bob).send(alice, 'Ping private');
    await until(server, 'user notification shown', () =>
      Notification.shown.some((n) => n.tag === String(bob.id))
    );
    expect(window.uiNotificationsManager.soundsPlayed[String(bob.id)]).toBeDefined();

    server.device(carol).send(club, 'Ping group');
    await until(server, 'group notification shown', () =>
      Notification.shown.some((n) => n.tag === String(-club.id))
    );
    expect(window.uiNotificationsManager.soundsPlayed[String(-club.id)]).toBeDefined();

    server.device(carol).send(news, 'Ping channel');
    await until(server, 'channel notification shown', () =>
      Notification.shown.some((n) => n.tag === String(-news.id))
    );
    expect(window.uiNotificationsManager.soundsPlayed[String(-news.id)]).toBeDefined();

    // Focus and read each chat -> soundsPlayed entry is cleared by NOTIFICATION_RESET.
    document.hasFocus = origHasFocus;
    window.dispatchEvent(new Event('focus'));
    await openChat(user, 'Bob');
    await user.see('.chat.active .bubble .translatable-message', 'Ping private');
    await until(server, 'bob sound state reset', () =>
      window.uiNotificationsManager.soundsPlayed[String(bob.id)] === undefined
    );

    await openChat(user, 'Book club');
    await user.see('.chat.active .bubble .translatable-message', 'Ping group');
    await until(server, 'group sound state reset', () =>
      window.uiNotificationsManager.soundsPlayed[String(-club.id)] === undefined
    );

    await openChat(user, 'News channel');
    await user.see('.chat.active .bubble .translatable-message', 'Ping channel');
    await until(server, 'channel sound state reset', () =>
      window.uiNotificationsManager.soundsPlayed[String(-news.id)] === undefined
    );
  } finally {
    document.hasFocus = origHasFocus;
  }
});
