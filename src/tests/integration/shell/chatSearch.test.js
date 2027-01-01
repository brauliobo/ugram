import {boot} from '../app';
import {openChat} from '../chat';
import {texts} from '../user';
import {getIconContent} from '@components/icon';
import {TelegramServer} from '../../telegramApi/server';

it('searches inside a chat by text, sender, date and hashtag and keeps search context when jumping', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', phone: '15550100003'});
  const guild = server.world.addSupergroup({title: 'Design Guild', creator: alice, members: [bob, carol]});
  const publicChannel = server.world.addChannel({title: 'Public Design', creator: carol, username: 'publicdesign'});

  const oldDate = server.world.now - 10 * 86400;
  server.world.send(bob.id, guild.peer, {text: 'Legacy #layout notes', date: oldDate});
  server.world.send(bob.id, guild.peer, {text: 'Sprint #layout draft'});
  server.world.send(carol.id, guild.peer, {text: 'Approved #layout checklist'});
  server.world.send(carol.id, publicChannel.peer, {text: 'Community #layout showcase'});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Design Guild');

  // Open in-chat search from the chat topbar
  await user.click('.chat.active .topbar .chat-utils .btn-icon', getIconContent('search'));
  await user.see('.chat-search-sidebar-tab');

  // Search by text, see result list and counter, and jump between hits keeping context
  await user.type('.chat-search-sidebar-tab .input-search-input', 'layout');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Approved #layout checklist');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Sprint #layout draft');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Legacy #layout notes');
  await user.see('.chat-search-sidebar-tab', '3 messages');

  await user.click('.chat-search-sidebar-tab .topbar-search-result', 'Approved #layout checklist');
  await user.see('.chat-search-sidebar-tab', '1 of 3');
  await user.see('.chat.active .bubble .translatable-message', 'Approved #layout checklist');

  // Stepping to the next hit keeps the search tab and counter active
  await user.click('.chat-search-sidebar-tab .btn-icon', getIconContent('up'));
  await user.see('.chat-search-sidebar-tab', '2 of 3');

  // Filter by sender using the member picker
  await user.type('.chat-search-sidebar-tab .input-search-input', '');
  await user.click('.chat-search-sidebar-tab button[title="Filter by member (from:)"]');
  await user.see('.chat-search-sidebar-tab .topbar-search-left-sender', 'Carol');
  await user.click('.chat-search-sidebar-tab .topbar-search-left-sender', 'Carol');
  await user.see('.chat-search-sidebar-tab .ds-pill', 'Carol');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Approved #layout checklist');
  expect(texts('.chat-search-sidebar-tab .topbar-search-result')).toHaveLength(1);
  expect(server.requestsOf('channels.getParticipants').length).toBeGreaterThan(0);
  expect(server.requestsOf('messages.search').some((r) => r.params.from_id?.user_id === carol.id)).toBe(true);

  // Clear sender chip and filter by date preset (Today)
  await user.click('.chat-search-sidebar-tab .ds-pill__remove');
  await user.click('.chat-search-sidebar-tab button[title="Search filters"]');
  await user.click('.chat-search-sidebar-tab button', 'Today');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Approved #layout checklist');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Sprint #layout draft');
  await user.gone('.chat-search-sidebar-tab .topbar-search-result', 'Legacy #layout notes');
  expect(server.requestsOf('messages.search').some((r) => r.params.min_date > oldDate)).toBe(true);

  // Reset filters, open the chat date calendar from a date divider and jump to a date
  await user.click('.chat-search-sidebar-tab button', 'Reset filters');
  await user.click('.chat.active .bubble.is-date:not(.is-sticky):not(.is-fake) .bubble-content');
  await user.see('[data-testid="date-picker-popup"]');
  expect(await server.request('messages.getSearchResultsCalendar')).toBeTruthy();
  await user.click('[data-testid="date-picker-popup"] .date-picker-month-date:not([disabled])');
  await user.click('[data-testid="date-picker-confirm"]');
  await user.gone('[data-testid="date-picker-popup"]');
  expect(await server.request('messages.getHistory', ({offset_date}) => offset_date > 0)).toBeTruthy();

  // Search by hashtag across scopes (This Chat vs Public Posts)
  await user.type('.chat-search-sidebar-tab .input-search-input', '#layout');
  await user.see('.chat-search-sidebar-tab div:not([hidden]) > button', 'Public Posts');
  await user.click('.chat-search-sidebar-tab div:not([hidden]) > button', 'Public Posts');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Community #layout showcase');
  expect(server.requestsOf('channels.searchPosts').some((r) => r.params.hashtag === 'layout')).toBe(true);
});
