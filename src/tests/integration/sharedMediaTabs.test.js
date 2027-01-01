import {chatWithBob, openChat, peerUser} from './chat';
import {all, until} from './user';
import {mediaOf} from '../telegramApi/world/media';

it('switches every shared-media tab and media filter pill, rendering matching items and sending the right filters', async() => {
  const {server, user} = await chatWithBob((world, alice, bob) => {
    const media = mediaOf(world);
    media.sendPhoto(bob, alice, {caption: 'Shared blueprint photo'});
    media.sendVideo(bob, alice, {fileName: 'walkthrough.mp4', duration: 6});
    media.sendGif(bob, alice, {fileName: 'celebration.mp4'});
    media.sendDocument(bob, alice, {fileName: 'Architecture.pdf', mimeType: 'application/pdf'});
    world.send(bob.id, peerUser(alice), {text: 'Design spec https://example.com/spec'});
    media.sendAudio(bob, alice, {title: 'Midnight Signal', performer: 'Synthetix', fileName: 'midnight.mp3'});
    media.sendVoice(bob, alice, {duration: 4});
  });

  await openChat(user, 'Bob');
  await user.click('.chat.active [data-testid="chat-topbar-sidebar-toggle"]');
  await user.see('.shared-media-container .search-super');

  await until(server, 'getSearchCounters received all shared-media filters', () => {
    const filters = server.requestsOf('messages.getSearchCounters')
      .flatMap((req) => (req.params.filters || []).map((f) => f._));
    return [
      'inputMessagesFilterPhotoVideo',
      'inputMessagesFilterPhotos',
      'inputMessagesFilterVideo',
      'inputMessagesFilterGif',
      'inputMessagesFilterDocument',
      'inputMessagesFilterUrl',
      'inputMessagesFilterMusic',
      'inputMessagesFilterRoundVoice'
    ].every((name) => filters.includes(name));
  });

  // Media tab starts on Photo+Video (2 grid items: photo + video, excluding GIF)
  await until(server, 'initial photo+video grid', () =>
    all('.shared-media-container .search-super-content-media .grid-item').length === 2
  );
  expect(server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterPhotoVideo')).toBe(true);

  // Photos sub-filter
  await user.click('.shared-media-container [data-testid="search-super-media-filter-bar"] button', 'Photos');
  await until(server, 'photos filter grid', () =>
    all('.shared-media-container .search-super-content-media .grid-item').length === 1 &&
    server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterPhotos')
  );

  // Videos sub-filter
  await user.click('.shared-media-container [data-testid="search-super-media-filter-bar"] button', 'Videos');
  await until(server, 'videos filter grid', () =>
    all('.shared-media-container .search-super-content-media .grid-item').length === 1 &&
    server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterVideo')
  );

  // GIFs sub-filter
  await user.click('.shared-media-container [data-testid="search-super-media-filter-bar"] button', 'GIFs');
  await until(server, 'gifs filter grid', () =>
    all('.shared-media-container .search-super-content-media .grid-item').length === 1 &&
    server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterGif')
  );

  // Files tab
  await user.click('.shared-media-container .search-super-tabs .menu-horizontal-div-item', 'Files');
  await user.see('.shared-media-container .search-super-content-files', 'Architecture.pdf');
  expect(server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterDocument')).toBe(true);

  // Links tab
  await user.click('.shared-media-container .search-super-tabs .menu-horizontal-div-item', 'Links');
  await user.see('.shared-media-container .search-super-content-links', 'https://example.com/spec');
  expect(server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterUrl')).toBe(true);

  // Music tab
  await user.click('.shared-media-container .search-super-tabs .menu-horizontal-div-item', 'Music');
  await user.see('.shared-media-container .search-super-content-music', 'Midnight Signal');
  expect(server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterMusic')).toBe(true);

  // Voice tab
  await user.click('.shared-media-container .search-super-tabs .menu-horizontal-div-item', 'Voice');
  await user.see('.shared-media-container .search-super-content-voice .audio');
  expect(server.requestsOf('messages.search').some((r) => r.params.filter?._ === 'inputMessagesFilterRoundVoice')).toBe(true);
}, 60_000);
