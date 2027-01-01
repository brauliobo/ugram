import {boot} from './app';
import {peerUser} from './chat';
import {all, until} from './user';
import {TelegramServer} from '../telegramApi/server';
import {mediaOf} from '../telegramApi/world/media';

it('applies every global search filter tab, media pill, and chat scope and sends matching searchGlobal requests', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const guild = world.addSupergroup({title: 'Design Guild', creator: alice, members: [bob]});
  const news = world.addChannel({title: 'Release Channel', creator: alice});
  const archivedUser = world.addUser({firstName: 'Archive Dan', phone: '15550100003'});

  const media = mediaOf(world);
  world.send(bob.id, peerUser(alice), {text: 'Private roadmap note'});
  world.send(bob.id, guild.peer, {text: 'Group roadmap sync'});
  world.send(alice.id, news.peer, {text: 'Channel roadmap broadcast'});
  world.send(archivedUser.id, peerUser(alice), {text: 'Archived roadmap memo'});
  world.dialogState(alice.id, peerUser(archivedUser)).folderId = 1;

  media.sendPhoto(bob, alice, {caption: 'Global photo sample'});
  media.sendVideo(bob, alice, {fileName: 'global-demo.mp4', duration: 5});
  media.sendGif(bob, alice, {fileName: 'global-loop.mp4'});
  media.sendDocument(bob, alice, {fileName: 'GlobalReport.pdf', mimeType: 'application/pdf'});
  world.send(bob.id, peerUser(alice), {text: 'Global reference https://example.org/global'});
  media.sendAudio(bob, alice, {title: 'Global Anthem', performer: 'Orchestra', fileName: 'anthem.mp3'});
  media.sendVoice(bob, alice, {duration: 3});

  const {user} = await boot({server, accounts: [alice]});

  // Focus global search in the left sidebar and open the Filters panel
  await user.type('#column-left .input-search-input', '');
  await user.see('#search-container .search-super');
  await user.click('#column-left button[title="Search filters"]');

  // Media filter (Photos) -> switches to Media tab (Photo+Video, then Photos/Videos/GIFs pills)
  await user.click('#search-container button', 'Photos');
  await user.see('#search-container .ds-pill--removable', 'Photos');
  await until(server, 'global media grid loaded', () =>
    all('#search-container .search-super-content-media .grid-item').length === 2
  );
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterPhotoVideo')).toBe(true);

  await user.click('#search-container [data-testid="search-super-media-filter-bar"] button', 'Photos');
  await until(server, 'global photos pill', () =>
    all('#search-container .search-super-content-media .grid-item').length === 1 &&
    server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterPhotos')
  );

  await user.click('#search-container [data-testid="search-super-media-filter-bar"] button', 'Videos');
  await until(server, 'global videos pill', () =>
    all('#search-container .search-super-content-media .grid-item').length === 1 &&
    server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterVideo')
  );

  await user.click('#search-container [data-testid="search-super-media-filter-bar"] button', 'GIFs');
  await until(server, 'global gifs pill', () =>
    all('#search-container .search-super-content-media .grid-item').length === 1 &&
    server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterGif')
  );

  // Files filter pill -> Files tab
  await user.click('#search-container button', 'Files');
  await user.see('#search-container .search-super-content-files', 'GlobalReport.pdf');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterDocument')).toBe(true);

  // Links filter pill -> Links tab
  await user.click('#search-container button', 'Links');
  await user.see('#search-container .search-super-content-links', 'https://example.org/global');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterUrl')).toBe(true);

  // Music filter pill -> Music tab
  await user.click('#search-container button', 'Music');
  await user.see('#search-container .search-super-content-music', 'Global Anthem');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterMusic')).toBe(true);

  // Voice filter pill -> Voice tab
  await user.click('#search-container button', 'Voice');
  await user.see('#search-container .search-super-content-voice .audio');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterRoundVoice')).toBe(true);

  // Return to All (Chats tab) and search by query + chat scopes (Users, Groups, Channels, Archived)
  await user.click('#search-container button', 'All');
  await user.gone('#search-container .ds-pill--removable');
  await user.type('#column-left .input-search-input', 'roadmap');
  await user.see('#search-container .search-super-content-chats', 'Private roadmap note');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.filter?._ === 'inputMessagesFilterEmpty' && r.params.q === 'roadmap')).toBe(true);

  await user.click('#search-container button', 'Users');
  await user.see('#search-container .ds-pill--removable', 'Users');
  await until(server, 'users_only searchGlobal', () =>
    server.requestsOf('messages.searchGlobal').some((r) => r.params.pFlags?.users_only && r.params.filter?._ === 'inputMessagesFilterEmpty')
  );

  await user.click('#search-container button', 'Groups');
  await user.see('#search-container .search-super-content-chats', 'Group roadmap sync');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.pFlags?.groups_only)).toBe(true);

  await user.click('#search-container button', 'Channels');
  await user.see('#search-container .search-super-content-chats', 'Channel roadmap broadcast');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.pFlags?.broadcasts_only)).toBe(true);

  await user.click('#search-container button', 'Archived');
  await user.see('#search-container .search-super-content-chats', 'Archived roadmap memo');
  expect(server.requestsOf('messages.searchGlobal').some((r) => r.params.folder_id === 1)).toBe(true);

  await user.click('#search-container button', 'Reset filters');
  await user.gone('#search-container .ds-pill--removable');
}, 60_000);
