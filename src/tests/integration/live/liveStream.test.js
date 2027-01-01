import {installServiceWorker} from '../../fakes/serviceWorker';
import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const START_POPUP = '[data-testid="rtmp-start-stream-popup"]';
const ADMIN_STREAM = '[data-testid="rtmp-admin-stream"]';
const VIEWER = '.media-viewer-whole.live';

test('Alice starts and manages an RTMP live stream, and joins another channel live stream as a viewer', async() => {
  const sw = installServiceWorker();
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const newsChannel = server.world.addChannel({title: 'News Live', creator: alice, username: 'newslive', members: [bob]});
  const worldChannel = server.world.addChannel({title: 'World Live', creator: bob, username: 'worldlive', members: [alice]});
  server.world.send(alice.id, newsChannel.peer, {text: 'Opening soon'});
  server.world.send(bob.id, worldChannel.peer, {text: 'Live broadcast ready'});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'News Live');

  // Open Stream With..., reveal and copy RTMP URL/key, then start streaming.
  await user.click('.chat.active .chat-utils > .btn-menu-toggle:not(.hide)');
  await user.click('.btn-menu.active .btn-menu-item', 'Stream With...');
  await user.see(START_POPUP);
  await user.see(`${START_POPUP} [data-testid="rtmp-admin-stream-url"]`, 'rtmps://dc2-1.rtmp.t.me/s/');
  const maskedKey = await user.see(`${START_POPUP} [data-testid="rtmp-admin-stream-key"]`, '·');
  expect(maskedKey.textContent).not.toContain(`rtmp-key-${newsChannel.id}-1`);

  await user.click(`${START_POPUP} [data-testid="rtmp-admin-stream-show-key"]`);
  await user.see(`${START_POPUP} [data-testid="rtmp-admin-stream-key"]`, `rtmp-key-${newsChannel.id}-1`);
  await user.click(`${START_POPUP} [data-testid="rtmp-admin-stream-url"]`);
  await user.see('.toast.is-visible', 'URL copied to clipboard');
  await user.click(START_POPUP);
  await user.gone('.toast.is-visible');
  await user.click(`${START_POPUP} [data-testid="rtmp-admin-stream-key"]`);
  await user.see('.toast.is-visible', 'Key copied to clipboard');
  await user.click(START_POPUP);
  await user.gone('.toast.is-visible');

  await user.click(`${START_POPUP} .rtmp-popup-button`, 'START STREAMING');
  const createReq = await server.request('phone.createGroupCall');
  expect(createReq.params.pFlags.rtmp_stream).toBe(true);
  await server.request('phone.joinGroupCall');

  // Viewer opens with the embedded AdminStreamPopup panel and viewer counter.
  await user.see(VIEWER);
  await user.see(`${VIEWER} ${ADMIN_STREAM} [data-testid="rtmp-admin-stream-url"]`, 'rtmps://dc2-1.rtmp.t.me/s/');
  const maskedViewerKey = await user.see(`${VIEWER} ${ADMIN_STREAM} [data-testid="rtmp-admin-stream-key"]`, '·');
  expect(maskedViewerKey.textContent).not.toContain(`rtmp-key-${newsChannel.id}-1`);
  await user.click(`${VIEWER} ${ADMIN_STREAM} [data-testid="rtmp-admin-stream-show-key"]`);
  await user.see(`${VIEWER} ${ADMIN_STREAM} [data-testid="rtmp-admin-stream-key"]`, `rtmp-key-${newsChannel.id}-1`);
  await user.see(`${VIEWER} .left-controls-watching`, '1 watching');

  // Another subscriber joins the stream; viewer count updates live.
  const calls = groupCallsOf(server);
  calls.join(newsChannel.call, bob.id, peerUser(bob), {muted: true});
  await user.see(`${VIEWER} .left-controls-watching`, '2 watching');

  // Open Stream Settings from the player menu, revoke the stream key, and end the stream.
  await user.click(`${VIEWER} .right-controls .btn-menu-toggle`);
  await user.click('.btn-menu.active .btn-menu-item', 'Stream Settings');
  await user.see(START_POPUP);
  await user.click(`${START_POPUP} .rtmp-data-row_danger`, 'Revoke Stream Key');
  const revokeReq = await server.request('phone.getGroupCallStreamRtmpUrl', (p) => !!p.revoke);
  expect(revokeReq.params.revoke).toBe(true);
  await user.click(`${START_POPUP} [data-testid="rtmp-admin-stream-show-key"]`);
  await user.see(`${START_POPUP} [data-testid="rtmp-admin-stream-key"]`, `rtmp-key-${newsChannel.id}-2`);

  await user.click(`${START_POPUP} .rtmp-popup-button_danger`, 'END LIVE STREAM');
  await server.request('phone.discardGroupCall');
  await user.gone(VIEWER);
  expect(sw.dispatched.some((entry) => entry.type === 'leaveRtmpCall' && Array.isArray(entry.payload) && entry.payload.length === 2)).toBe(true);

  // Credential fetch error when reopening Stream With... shows an error toast and keeps the app usable.
  const previousUrlReqs = new Set(server.requestsOf('phone.getGroupCallStreamRtmpUrl'));
  server.failNext('phone.getGroupCallStreamRtmpUrl', 'CHAT_ADMIN_REQUIRED');
  await user.click('.chat.active .chat-utils > .btn-menu-toggle:not(.hide)');
  await user.click('.btn-menu.active .btn-menu-item', 'Stream With...');
  const failedUrlReq = await server.request('phone.getGroupCallStreamRtmpUrl', (_p, req) => !previousUrlReqs.has(req));
  await user.see('.toast.is-visible', 'An error occurred');
  expect(failedUrlReq.error?.type).toBe('CHAT_ADMIN_REQUIRED');
  await user.gone(START_POPUP);
  await user.click('.chat.active');
  await user.gone('.toast.is-visible');

  // Switch to World Live (active RTMP stream hosted by Bob) as a viewer.
  const {call: worldCall} = calls.create(worldChannel, bob.id, {rtmpStream: true});
  calls.join(worldCall, bob.id, peerUser(bob), {muted: true});

  await openChat(user, 'World Live');
  await user.see('.chat.active .pinned-live:not(.hide) .pinned-live-title', 'Live Stream');
  await user.see('.chat.active .pinned-live:not(.hide) .pinned-live-subtitle', '1 watching');

  await user.click('.chat.active .pinned-live-action-button', 'Join');
  await server.request('phone.joinGroupCall', (p) => String(p.call.id) === String(worldCall.id));
  await user.see(VIEWER);
  await user.see(`${VIEWER} .left-controls-watching`, '2 watching');
  await user.see('.chat.active .pinned-live.hide');

  await user.click(`${VIEWER} .media-viewer-buttons > button:last-child`);
  await server.request('phone.leaveGroupCall', (p) => String(p.call.id) === String(worldCall.id));
  await user.gone(VIEWER);
  await user.see('.chat.active .pinned-live:not(.hide) .pinned-live-subtitle', '1 watching');
}, 60_000);
