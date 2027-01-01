import {TelegramServer} from '../telegramApi/server';
import {group, rights} from '../telegramApi/world/groups';
import {boot} from './app';
import {openChat} from './chat';
import {texts} from './user';

it('hides management and moderation buttons when an admin lacks the corresponding right', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  const limitedMod = world.addSupergroup({
    title: 'Limited Mod',
    creator: bob,
    members: [alice]
  });
  group(limitedMod).roles.set(alice.id, {
    inviterId: bob.id,
    date: world.now,
    adminRights: rights('chatAdminRights', ['delete_messages', 'other'])
  });
  world.send(bob.id, limitedMod.peer, {text: 'Limited message'});

  const fullMod = world.addSupergroup({
    title: 'Full Mod',
    creator: bob,
    members: [alice]
  });
  group(fullMod).roles.set(alice.id, {
    inviterId: bob.id,
    date: world.now,
    adminRights: rights('chatAdminRights', ['manage_call', 'pin_messages', 'other'])
  });
  world.send(bob.id, fullMod.peer, {text: 'Full message'});

  const noPinGroup = world.addGroup({
    title: 'No Pin Group',
    creator: bob,
    members: [alice]
  });
  group(noPinGroup).defaultRights = rights('chatBannedRights', ['pin_messages'], {until_date: 0x7fffffff});
  world.send(bob.id, noPinGroup.peer, {text: 'Group announcement'});

  const {user} = await boot({server, accounts: [alice]});

  // Admin without manage_call does not get Video Chat
  await openChat(user, 'Limited Mod');
  await user.see('.bubble .translatable-message', 'Limited message');
  await user.click('.topbar .chat-utils .btn-menu-toggle');
  await user.see('.btn-menu.active .btn-menu-item');
  expect(texts('.btn-menu.active .btn-menu-item')).not.toContain('Video Chat');
  await user.click('.topbar .chat-utils .btn-menu-toggle');
  await user.gone('.btn-menu.active');

  // Admin with manage_call gets Video Chat
  await openChat(user, 'Full Mod');
  await user.see('.bubble .translatable-message', 'Full message');
  await user.click('.topbar .chat-utils .btn-menu-toggle');
  await user.see('.btn-menu.active .btn-menu-item', 'Video Chat');
  await user.click('.topbar .chat-utils .btn-menu-toggle');
  await user.gone('.btn-menu.active');

  // Member without pin_messages in basic group does not get Pin in message menu
  await openChat(user, 'No Pin Group');
  await user.see('.bubble .translatable-message', 'Group announcement');
  await user.contextMenu('.bubble .translatable-message', 'Group announcement');
  await user.see('.chat-contextmenu.active .btn-menu-item');
  expect(texts('.chat-contextmenu.active .btn-menu-item')).not.toContain('Pin');
}, 60_000);
