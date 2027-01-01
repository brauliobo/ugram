import {TelegramServer} from '../telegramApi/server';
import {group, rights} from '../telegramApi/world/groups';
import {boot} from './app';
import {chooseInMessageMenu, openChat} from './chat';
import {texts} from './user';

it('shows blocked attachment feedback to a restricted group member and filters restricted targets', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});

  const pollRestricted = world.addGroup({
    title: 'No Polls Chat',
    creator: bob,
    members: [alice]
  });
  group(pollRestricted).defaultRights = rights('chatBannedRights', ['send_polls'], {until_date: 0x7fffffff});
  world.send(bob.id, pollRestricted.peer, {text: 'Welcome to group'});

  const textRestricted = world.addSupergroup({
    title: 'Read Only Chat',
    creator: bob,
    members: [alice]
  });
  group(textRestricted).banned.set(alice.id, {
    rights: rights('chatBannedRights', ['send_plain'], {until_date: 0x7fffffff}),
    date: world.now,
    kickedBy: bob.id
  });
  world.send(bob.id, textRestricted.peer, {text: 'Announcements only'});

  const {user} = await boot({server, accounts: [alice]});

  // Read-only text restriction disables the composer input
  await openChat(user, 'Read Only Chat');
  await user.see('.bubble .translatable-message', 'Announcements only');
  await user.see('.input-message-input[data-peer-id][contenteditable="false"]');

  // Forward picker hides chats where Alice lacks send_plain
  await openChat(user, 'No Polls Chat');
  await user.see('.bubble .translatable-message', 'Welcome to group');
  await chooseInMessageMenu(user, 'Welcome to group', 'Forward');
  await user.see('.popup-forward-recipient-title', 'No Polls Chat');
  const forwardTargets = texts('.popup-forward-recipient-title');
  expect(forwardTargets).toContain('No Polls Chat');
  expect(forwardTargets).not.toContain('Read Only Chat');
  await user.click('.popup-close');
  await user.gone('.popup-forward-recipient-title');

  // Poll restriction toast in attach menu
  await user.click('.chat.active [data-testid="chat-composer-attach"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Poll');
  await user.see('.toast', 'Sorry, sending polls is not allowed in this group.');
}, 60_000);
