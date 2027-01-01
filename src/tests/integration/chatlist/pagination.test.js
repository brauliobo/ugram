import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {setPinned, setPromoData} from '../../telegramApi/world/chatlist';
import {mediaOf} from '../../telegramApi/world/media';
import {
  chatRow,
  chatSubtitle,
  chatTitles,
  giveViewportHeight,
  isChatPinned,
  seeChatStatus,
  seeChatUnread
} from './helpers';

it('loads pinned chats, badges, media/service/draft previews, ticks, dates, and paginates past 100 dialogs on scroll', async() => {
  giveViewportHeight(720);
  const server = new TelegramServer();
  const {world} = server;
  const media = mediaOf(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  setPromoData(world, alice.id, {pendingSuggestions: ['BIRTHDAY_CONTACTS_TODAY']});

  const pinRead = world.addUser({firstName: 'Pin Read', phone: '15550100002'});
  const pinMention = world.addUser({firstName: 'Pin Mention', phone: '15550100003'});
  const multiMention = world.addUser({firstName: 'Multi Mention', phone: '15550100004'});
  const photoPeer = world.addUser({firstName: 'Photo Chat', phone: '15550100005'});
  const videoPeer = world.addUser({firstName: 'Video Chat', phone: '15550100006'});
  const voicePeer = world.addUser({firstName: 'Voice Chat', phone: '15550100007'});
  const draftPeer = world.addUser({firstName: 'Draft Chat', phone: '15550100008'});
  const outPeer = world.addUser({firstName: 'Out Chat', phone: '15550100009'});
  const helperBot = world.addUser({firstName: 'Helper Bot', phone: '15550100010', bot: true});
  const weekdayPeer = world.addUser({firstName: 'Weekday Chat', phone: '15550100011'});
  const monthPeer = world.addUser({firstName: 'Month Chat', phone: '15550100012'});

  const designGroup = world.addGroup({title: 'Design Group', creator: alice, members: [pinRead]});
  const newsChannel = world.addChannel({title: 'News Channel', creator: alice});
  const teamSuper = world.addSupergroup({title: 'Team Super', creator: alice, members: [pinRead]});

  const bulkUsers = Array.from({length: 110}, (_, i) => world.addUser({
    firstName: `Bulk ${String(i + 1).padStart(3, '0')}`,
    phone: `15550200${String(i).padStart(3, '0')}`
  }));

  // Oldest dates first (15d ago, 3d ago), then 110 bulk chats, then recent/top feature chats.
  const baseNow = world.now;
  world.send(monthPeer.id, peerUser(alice), {text: 'Old month msg', date: baseNow - 15 * 86400});
  world.read(alice.id, peerUser(monthPeer));
  world.send(weekdayPeer.id, peerUser(alice), {text: 'Old weekday msg', date: baseNow - 3 * 86400});
  world.read(alice.id, peerUser(weekdayPeer));

  bulkUsers.forEach((u, i) => {
    world.send(u.id, peerUser(alice), {text: `Bulk line ${i + 1}`, date: baseNow - 5000 + i * 10});
    world.read(alice.id, peerUser(u));
  });

  // Top unpinned rows (chronological ascending -> newest at top).
  world.send(pinRead.id, peerUser(alice), {text: 'Pinned history', date: baseNow - 1500});
  world.send(alice.id, peerUser(pinRead), {text: 'Pinned read', date: baseNow - 1400});
  world.read(pinRead.id, peerUser(alice));

  world.send(pinMention.id, peerUser(alice), {text: 'Ping @Alice pinned', mentioned: true, date: baseNow - 1300});

  world.send(alice.id, peerUser(draftPeer), {text: 'Old draft thread', date: baseNow - 1200});
  world.send(helperBot.id, peerUser(alice), {text: 'Bot ready', date: baseNow - 1100});
  world.send(alice.id, peerUser(helperBot), {text: 'Ping bot', date: baseNow - 1000});
  world.send(alice.id, teamSuper.peer, {text: 'Super post', date: baseNow - 900});
  world.send(alice.id, newsChannel.peer, {text: 'Broadcast post', date: baseNow - 800});
  world.send(alice.id, peerUser(outPeer), {text: 'Sent unread', date: baseNow - 700});
  media.sendVoice(voicePeer, alice);
  media.sendVideo(videoPeer, alice, {caption: 'Clip caption'});
  media.sendPhoto(photoPeer, alice, {caption: 'Photo caption'});
  world.send(multiMention.id, peerUser(alice), {text: 'Unread one'});
  world.send(multiMention.id, peerUser(alice), {text: 'Unread two'});
  world.send(multiMention.id, peerUser(alice), {text: 'Unread @Alice mention', mentioned: true});
  world.saveDraft(alice.id, peerUser(draftPeer), {message: 'Draft reply'});

  // Pin two chats (Pin Mention first -> then Pin Read on top of pinned order).
  setPinned(world, alice.id, peerUser(pinMention), true, {notify: false});
  setPinned(world, alice.id, peerUser(pinRead), true, {notify: false});

  const {user} = await boot({server, accounts: [alice]});

  await seeChatUnread(server, 'Multi Mention', '3');
  await seeChatUnread(server, 'Pin Mention', '@');
  await seeChatStatus(server, 'Pin Read', 'read');

  // Verify pinned dialogs stay first above unpinned rows and virtualizer uses 62px rows.
  const topTitles = chatTitles();
  expect(topTitles.slice(0, 2)).toEqual(['Pin Read', 'Pin Mention']);
  expect(isChatPinned('Pin Read')).toBe(true);
  expect(isChatPinned('Pin Mention')).toBe(true);
  expect(chatRow('Pin Read').querySelector('.dialog-subtitle-badge-pinned')).not.toBeNull();
  expect(chatRow('Pin Read').querySelector('.dialog-subtitle-badge-pinned.identity-circle')).toBeNull();
  expect(chatRow('Pin Read').style.top).toBe('0px');
  expect(chatRow('Pin Mention').style.top).toBe('62px');

  // Mention badges: single unread mention merges into '@' badge without separate mention badge; multiple unread show both.
  expect(chatRow('Pin Mention').querySelector('.dialog-subtitle-badge-unread.mention')).not.toBeNull();
  expect(chatRow('Pin Mention').querySelector('.dialog-subtitle-badge-mention.is-visible')).toBeNull();
  expect(chatRow('Multi Mention').querySelector('.dialog-subtitle-badge-unread.mention')).toBeNull();
  expect(chatRow('Multi Mention').querySelector('.dialog-subtitle-badge-mention.is-visible')).not.toBeNull();

  // Draft, media (photo, video, voice), and service previews + ticks.
  expect(chatSubtitle('Draft Chat')).toContain('Draft:');
  expect(chatSubtitle('Draft Chat')).toContain('Draft reply');
  await user.see('.chatlist-chat[data-peer-id="' + peerUser(photoPeer).user_id + '"] .dialog-subtitle-media:not(.is-fallback) .media-photo');
  expect(chatSubtitle('Photo Chat')).toContain('Photo caption');
  expect(chatRow('Video Chat').querySelector('.dialog-subtitle-media .dialog-subtitle-media-play')).not.toBeNull();
  expect(chatSubtitle('Video Chat')).toContain('Clip caption');
  expect(chatRow('Voice Chat').querySelector('.dialog-subtitle-media.is-fallback.is-voice')).not.toBeNull();

  await seeChatStatus(server, 'Out Chat', 'sent');
  await seeChatStatus(server, 'News Channel', '');
  await seeChatStatus(server, 'Team Super', 'sent');
  await seeChatStatus(server, 'Helper Bot', 'read');

  // Check initial < 20h timestamp format (HH:MM) and no 'undefined' leaked in overlay.
  const recentTime = chatRow('Multi Mention').querySelector('.message-time').textContent.trim();
  expect(recentTime).toMatch(/^\d{1,2}:\d{2}(\s?[AP]M)?$/);
  expect(document.querySelector('.chatlist-overlay #folders-tabs')).not.toBeNull();
  expect(document.querySelector('.chatlist-overlay .menu-horizontal-scrollable')).not.toBeNull();
  expect(document.querySelector('.chatlist-overlay').textContent).not.toContain('undefined');
  expect(document.body.textContent).not.toContain('undefined');

  // Virtual list has not rendered the oldest page yet.
  expect(chatRow('Bulk 001')).toBeUndefined();
  expect(server.requestsOf('messages.getDialogs').filter((r) => !r.params.folder_id).length).toBeGreaterThanOrEqual(1);
  expect(server.requestsOf('help.getPromoData').length).toBeGreaterThanOrEqual(1);

  // Scroll down past several virtual pages (20, 40, 60, 80, >100) to trigger a second server messages.getDialogs page.
  const scrollable = document.querySelector('#folders-container .folders-scrollable.active');
  const scrollTo = (top) => {
    scrollable.scrollTop = top;
    scrollable.dispatchEvent(new Event('scroll'));
  };

  scrollTo(2200);
  await user.see('.chatlist-chat .user-title', 'Bulk 075');

  scrollTo(4200);
  await user.see('.chatlist-chat .user-title', 'Bulk 045');

  scrollTo(6200);
  await user.see('.chatlist-chat .user-title', 'Bulk 015');

  scrollTo(7800);
  await user.see('.chatlist-chat .user-title', 'Bulk 001');
  await user.see('.chatlist-chat .user-title', 'Weekday Chat');
  await user.see('.chatlist-chat .user-title', 'Month Chat');
  await user.gone('.loading-dialog-skeleton');

  const allChatsRequests = server.requestsOf('messages.getDialogs').filter((r) => !r.params.folder_id);
  expect(allChatsRequests.length).toBeGreaterThanOrEqual(2);
  expect(allChatsRequests.some((r) => r.params.offset_date > 0)).toBe(true);

  // Verify older dates (>24h weekday without HH:MM, and >=7d month/day) plus Design Group service preview.
  expect(chatRow('Weekday Chat').querySelector('.message-time').textContent.trim()).not.toMatch(/:/);
  expect(chatRow('Month Chat').querySelector('.message-time').textContent.trim()).toMatch(/\d/);
  // Scroll slightly back up to verify Design Group service preview, and reconnect syncs pinned dialogs.
  scrollTo(0);
  await user.see('.chatlist-chat .user-title', 'Design Group');
  expect(chatSubtitle('Design Group').toLowerCase()).toContain('created');

  server.disconnect();
  server.reconnect();
  expect((await server.request('messages.getPinnedDialogs')).params.folder_id).toBe(0);
});
