import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {texts} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {addTopPeer, setSearchPostsFlood} from '../../telegramApi/world/shell';

it('searches chats, people, global results, messages, recents, hashtags and public posts', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  const bob = server.world.addUser({firstName: 'Bob', username: 'bobroast', phone: '15550100002'});
  const carol = server.world.addUser({firstName: 'Carol', username: 'carolcoffee', phone: '15550100003'});
  const dave = server.world.addUser({firstName: 'Dave', username: 'davearchive', phone: '15550100004'});
  const coffeeChannel = server.world.addChannel({title: 'Coffee Gazette', creator: carol, username: 'coffeegazette'});
  const roastChannel = server.world.addChannel({title: 'Roast Dispatch', creator: carol, username: 'roastdispatch'});

  server.world.addContact(alice, bob);
  addTopPeer(server.world, alice, bob);
  server.world.send(bob.id, peerUser(alice), {text: 'Coffee beans arrived #espresso@roastdispatch'});
  server.world.send(carol.id, coffeeChannel.peer, {text: 'Best #espresso roast guide for coffee lovers'});
  server.world.send(carol.id, roastChannel.peer, {text: 'Fresh #espresso dispatch'});
  server.world.send(dave.id, peerUser(alice), {text: 'Archived coffee note'});
  server.world.dialogState(alice.id, peerUser(dave)).folderId = 1;
  setSearchPostsFlood(server.world, {remains: 5, totalDaily: 10});

  const {user} = await boot({server, accounts: [alice]});
  await user.see('.chatlist-chat', 'Bob');

  // Focusing global search with an empty query loads correspondent top peers
  const searchInput = await user.see('.item-main .input-search-input');
  searchInput.focus();
  await user.see('#search-container .search-group-people .chatlist-chat', 'Bob');
  expect(server.requestsOf('contacts.getTopPeers').length).toBeGreaterThan(0);

  // Typing a query groups local contacts/chats, public global results, and matching messages
  await user.type('.item-main .input-search-input', 'coffee');
  await user.see('#search-container .search-group-contacts .chatlist-chat', 'Bob');
  await user.see('#search-container .search-group-contacts .chatlist-chat', 'Carol');
  await user.see('#search-container .search-group-contacts .chatlist-chat', 'Coffee Gazette');
  await user.see('#search-container .search-group-messages .chatlist-chat', 'Coffee beans arrived');

  const contactSearch = await server.request('contacts.search', (p) => p.q === 'coffee');
  expect(contactSearch.params.q).toBe('coffee');
  const globalSearch = await server.request('messages.searchGlobal', (p) => p.q === 'coffee');
  expect(globalSearch.params.q).toBe('coffee');

  // Opening a global search hit opens the chat and records it in Recent
  await user.click('#search-container .search-group-contacts .chatlist-chat', 'Carol');
  await user.see('.chat.active .chat-info .peer-title', 'Carol');
  await user.gone('.item-main.is-search-active');

  // Re-opening search with an empty query displays Carol in Recent
  const reopenInput = await user.see('.item-main .input-search-input');
  reopenInput.blur();
  reopenInput.focus();
  await user.see('.item-main.is-search-active');
  await user.type('.item-main .input-search-input', '');
  await user.see('#search-container .search-group-recent .chatlist-chat', 'Carol');

  // Switching to Posts tab searches public channel posts (and surfaces FLOOD_WAIT errors cleanly)
  await user.click('#search-container .search-super-tabs .menu-horizontal-div-item', 'Posts');
  server.failNext('channels.searchPosts', 'FLOOD_WAIT_120');
  await user.type('.item-main .input-search-input', 'espresso');
  await user.see('#search-container .global-posts-search', 'error');

  await user.type('.item-main .input-search-input', 'coffee');
  await user.see('#search-container .global-posts-results .chatlist-chat', 'Coffee Gazette');
  expect(texts('#search-container .global-posts-results .dialog-subtitle').join(' ')).toContain('Best #espresso roast guide');
  expect(server.requestsOf('channels.checkSearchPostsFlood').length).toBeGreaterThan(0);
  expect(server.requestsOf('channels.searchPosts').some((r) => r.params.query === 'coffee')).toBe(true);

  // Closing search and opening Bob's chat lets us follow his #hashtag@channel link
  await user.click('.item-main .sidebar-back-button');
  await user.gone('.item-main.is-search-active');
  await openChat(user, 'Bob');
  await user.click('.bubble .anchor-hashtag', '#espresso@roastdispatch');

  await user.see('.chat.active .chat-info .peer-title', 'Roast Dispatch');
  await user.see('.chat-search-sidebar-tab .topbar-search-result', 'Fresh #espresso dispatch');
  expect(server.requestsOf('contacts.resolveUsername').some((r) => r.params.username === 'roastdispatch')).toBe(true);
  expect(server.requestsOf('messages.search').some((r) => r.params.q.includes('#espresso'))).toBe(true);

  // Documented SEARCH_QUERY_EMPTY error path on contacts.search still lets global message search show hits
  server.failNext('contacts.search', 'SEARCH_QUERY_EMPTY');
  await user.click('.chat-search-sidebar-tab .sidebar-close-button');
  const finalInput = await user.see('.item-main .input-search-input');
  finalInput.blur();
  finalInput.focus();
  await user.see('.item-main.is-search-active');
  await user.click('#search-container .search-super-tabs .menu-horizontal-div-item', 'Chats');
  await user.type('.item-main .input-search-input', 'arrived');
  await user.see('#search-container .search-group-messages .chatlist-chat', 'Coffee beans arrived');
});
