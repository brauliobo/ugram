import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {getIconContent} from '@components/icon';
import {until} from '../user';
import {reorderDialogFilters, setDialogFilter, setNotifySettings} from '../../telegramApi/world/chatlist';
import {
  chatTitles,
  giveViewportHeight,
  seeChatOrder
} from './helpers';

const railOrder = () => [...document.querySelectorAll('#folders-sidebar .folders-sidebar__folder-item[data-filter-id]')]
.map((el) => Number(el.dataset.filterId));

const tabsOrder = () => [...document.querySelectorAll('#folders-tabs .menu-horizontal-div-item[data-filter-id]')]
.map((el) => Number(el.dataset.filterId));

const folderContainer = (id) => () => document.querySelector(`#folders-container .folders-scrollable[data-filter-id="${id}"]`);

it('switches folders in tabs and sidebar rail with matching chats, counters, icons, and live updates', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  const dave = world.addUser({firstName: 'Dave', phone: '15550100004'});
  const bot = world.addUser({firstName: 'HelperBot', phone: '15550100005', bot: true});

  world.addContact(alice, bob);
  world.addContact(alice, dave);

  world.send(dave.id, peerUser(alice), {text: 'Hi from Dave'});
  world.read(alice.id, peerUser(dave));
  world.send(bot.id, peerUser(alice), {text: 'Bot alert'});
  world.send(carol.id, peerUser(alice), {text: 'Muted ping'});
  setNotifySettings(world, alice.id, peerUser(carol), {mute_until: 0x7fffffff}, {notify: false});
  world.send(bob.id, peerUser(alice), {text: 'Unread from Bob'});

  setDialogFilter(world, alice.id, 2, {
    title: 'People',
    emoticon: '🌹',
    pFlags: {contacts: true}
  }, {notify: false});
  setDialogFilter(world, alice.id, 3, {
    title: 'Muted',
    pFlags: {},
    include_peers: [peerUser(carol)]
  }, {notify: false});
  setDialogFilter(world, alice.id, 4, {
    title: 'Bots',
    emoticon: '🤖',
    pFlags: {bots: true}
  }, {notify: false});

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat .dialog-subtitle', 'Unread from Bob');
  await seeChatOrder(server, ['Bob', 'Carol', 'HelperBot', 'Dave']);

  // Horizontal tabs render in order with unmuted vs muted counters.
  await until(server, 'tabsOrder 0, 2, 3, 4', () => JSON.stringify(tabsOrder()) === JSON.stringify([0, 2, 3, 4]));
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"] .badge.badge-primary', '2');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"] .badge.badge-primary', '1');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="3"] .badge.badge-gray', '1');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="4"] .badge.badge-primary', '1');

  // Switch between horizontal folder tabs -> only matching chats are shown.
  await user.click('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]');
  await seeChatOrder(server, ['Bob', 'Dave'], folderContainer(2));
  await user.click('#folders-tabs .menu-horizontal-div-item[data-filter-id="3"]');
  await seeChatOrder(server, ['Carol'], folderContainer(3));
  await user.click('#folders-tabs .menu-horizontal-div-item[data-filter-id="4"]');
  await seeChatOrder(server, ['HelperBot'], folderContainer(4));

  // New message and read on another device update horizontal tab counters live and refresh folder 2 on switch.
  server.device(dave).send(alice, 'New from Dave');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"] .badge.badge-primary', '2');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"] .badge.badge-primary', '3');
  await user.click('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"]');
  await seeChatOrder(server, ['Dave', 'Bob'], folderContainer(2));

  world.read(alice.id, peerUser(bob));
  world.read(alice.id, peerUser(dave));
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="2"] .badge.is-badge-empty');
  await user.see('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"] .badge.badge-primary', '1');

  // Switch to the left folder rail via Chat Folders settings.
  await user.contextMenu('#folders-tabs .menu-horizontal-div-item[data-filter-id="0"]');
  await user.click('.btn-menu.active .btn-menu-item', 'Edit folders');
  await user.see('[data-testid="chat-folder-2"]', 'People');
  await user.click('input[aria-label="Folders on the Left"]');
  await user.see('#folders-sidebar [data-testid="folders-sidebar-list"]');
  expect(document.body.classList.contains('has-folders-sidebar')).toBe(true);
  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');

  // Verify emoji icons, native bot icon, and unread badges in the rail.
  await user.see('#folders-sidebar [data-testid="folder-item-2"] .folders-sidebar__folder-item-native-emoji', '🌹');
  await user.see('#folders-sidebar [data-testid="folder-item-3"] .folders-sidebar__folder-item-badge.badge-gray', '1');
  await user.see('#folders-sidebar [data-testid="folder-item-4"] .folders-sidebar__folder-item-icon', getIconContent('bot_filled'));

  // Switch via the vertical rail.
  await user.click('#folders-sidebar [data-testid="folder-item-2"] .folders-sidebar__folder-activation');
  await user.see('#folders-sidebar [data-testid="folder-item-2"].folders-sidebar__folder-item--selected');
  expect(chatTitles(folderContainer(2))).toEqual(['Dave', 'Bob']);

  // Live updateDialogFilter: rename folder 2, change its emoji, and include Carol.
  setDialogFilter(world, alice.id, 2, {
    title: 'VIP',
    emoticon: '📕',
    pFlags: {contacts: true},
    include_peers: [peerUser(carol)]
  });
  await user.see('#folders-sidebar [data-testid="folder-item-2"] .folders-sidebar__folder-item-name', 'VIP');
  await user.see('#folders-sidebar [data-testid="folder-item-2"] .folders-sidebar__folder-item-native-emoji', '📕');
  await user.see('#folders-sidebar [data-testid="folder-item-2"] .folders-sidebar__folder-item-badge.badge-gray', '1');
  await seeChatOrder(server, ['Dave', 'Bob', 'Carol'], folderContainer(2));

  // Live updateDialogFilterOrder reorders the rail.
  reorderDialogFilters(world, alice.id, [4, 3, 2]);
  await until(server, 'rail order 0, 4, 3, 2', () => JSON.stringify(railOrder()) === JSON.stringify([0, 4, 3, 2]));

  // Live updateDialogFilters refetches messages.getDialogFilters and removes deleted folder 3.
  setDialogFilter(world, alice.id, 3, undefined, {notify: false});
  reorderDialogFilters(world, alice.id, [2, 4], {notifyList: true});
  await server.request('messages.getDialogFilters');
  await user.gone('#folders-sidebar [data-testid="folder-item-3"]');
  await until(server, 'rail order 0, 2, 4', () => JSON.stringify(railOrder()) === JSON.stringify([0, 2, 4]));
});
