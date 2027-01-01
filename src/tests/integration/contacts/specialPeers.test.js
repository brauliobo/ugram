import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';

it('differentiates delete/leave menu actions, forum views, and channel message links via neutral peer queries', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const myNews = world.addChannel({title: 'My News', creator: alice, username: 'my_news'});
  const publicNews = world.addChannel({
    title: 'Public Feed',
    creator: bob,
    username: 'public_feed',
    members: [alice]
  });
  const forum = world.addSupergroup({title: 'Team Forum', creator: alice, forum: true});

  world.send(bob.id, peerUser(alice), {text: 'Private ping'});
  world.send(alice.id, myNews.peer, {text: 'Owned update'});
  world.send(bob.id, publicNews.peer, {text: 'Public announcement'});
  world.send(alice.id, forum.peer, {text: 'Welcome to forum'});

  const {user} = await boot({server, accounts: [alice]});

  await user.contextMenu('.chatlist-chat', 'Public Feed');
  await user.see('.btn-menu.active .btn-menu-item', 'Leave Channel');
  await user.click('.btn-menu.active .btn-menu-item', 'Leave Channel');
  await user.see('[data-testid="delete-dialog-popup"]', 'Leave channel');
  await user.click('[data-testid="delete-dialog-popup"] .popup-button', 'Cancel');
  await user.gone('[data-testid="delete-dialog-popup"]');

  await user.contextMenu('.chatlist-chat', 'My News');
  await user.see('.btn-menu.active .btn-menu-item', 'Delete Channel');
  await user.click('.btn-menu.active .btn-menu-item', 'Delete Channel');
  await user.see('[data-testid="delete-dialog-popup"]', 'Delete channel');
  await user.click('[data-testid="delete-dialog-popup"] .popup-button', 'Cancel');
  await user.gone('[data-testid="delete-dialog-popup"]');

  await user.contextMenu('.chatlist-chat', 'Team Forum');
  await user.see('.btn-menu.active .btn-menu-item', 'Delete Group');
  await user.click('.btn-menu.active .btn-menu-item', 'Delete Group');
  await user.see('[data-testid="delete-dialog-popup"]', 'Delete group');
  await user.click('[data-testid="delete-dialog-popup"] .popup-button', 'Cancel');
  await user.gone('[data-testid="delete-dialog-popup"]');

  await openChat(user, 'Public Feed');
  await user.contextMenu('.bubble .translatable-message', 'Public announcement');
  await user.see('.chat-contextmenu.active .btn-menu-item', 'Copy Message Link');
  await user.click('.chat-contextmenu.active .btn-menu-item', 'Copy Message Link');
  await user.gone('.chat-contextmenu.active');

  await user.see('.chatlist-chat', 'Team Forum');
  await user.click('.chatlist-chat', 'Team Forum');
  await user.see('.topics-container .peer-title', 'Team Forum');
  await user.see('.topics-container .chatlist-chat', 'General');
});
