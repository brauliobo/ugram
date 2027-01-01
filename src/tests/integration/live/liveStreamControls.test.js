import {installServiceWorker} from '../../fakes/serviceWorker';
import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';
import {exportInvite} from '../../telegramApi/world/invites';

const START_POPUP = '[data-testid="rtmp-start-stream-popup"]';
const RECORD_POPUP = '[data-testid="rtmp-record-popup"]';
const OUTPUT_POPUP = '[data-testid="rtmp-output-popup"]';
const VIEWER = '.media-viewer-whole.live';

test('Alice records a live stream, picks output device, forwards invite, rejoins at once, and closes on discard', async() => {
  const sw = installServiceWorker();
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const privateChannel = server.world.addChannel({title: 'Private Broadcast', creator: alice, members: [bob]});
  exportInvite(server.world, privateChannel, alice.id, {permanent: true});
  const worldChannel = server.world.addChannel({title: 'World Private', creator: bob, members: [alice]});
  server.world.send(alice.id, privateChannel.peer, {text: 'Private stream soon'});
  server.world.send(bob.id, peerUser(alice), {text: 'Share the link'});
  server.world.send(bob.id, worldChannel.peer, {text: 'World live ready'});

  const calls = groupCallsOf(server);
  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Private Broadcast');
  await user.click('.chat.active .chat-utils > .btn-menu-toggle:not(.hide)');
  await user.click('.btn-menu.active .btn-menu-item', 'Stream With...');
  await user.see(START_POPUP);
  await user.click(`${START_POPUP} .rtmp-popup-button`, 'START STREAMING');
  await server.request('phone.createGroupCall');
  await server.request('phone.joinGroupCall');
  await user.see(VIEWER);

  // Start and stop live-stream recording via RtmpRecordPopup.
  await user.click(`${VIEWER} .right-controls .btn-menu-toggle`);
  await user.click('.btn-menu.active .btn-menu-item', 'Start Recording');
  await user.see(RECORD_POPUP);
  await user.type(`${RECORD_POPUP} .rtmp-record-popup-config-name input`, 'Evening Broadcast');
  await user.click(`${RECORD_POPUP} .rtmp-record-popup-video-toggle`);
  const choices = document.querySelectorAll(`${RECORD_POPUP} .rtmp-record-popup-preview-choice`);
  expect(choices).toHaveLength(2);
  choices[1].click();
  await user.click(`${RECORD_POPUP} .rtmp-record-popup-button`, 'START RECORDING');

  const startRecReq = await server.request('phone.toggleGroupCallRecord', (p) => !!p.pFlags?.start);
  expect(startRecReq.params.pFlags.video).toBe(true);
  expect(startRecReq.params.video_portrait).toBe(true);
  expect(startRecReq.params.title).toBe('Evening Broadcast');

  // Pick an audio output device via OutputDevicePopup and verify video.sinkId updates.
  await user.click(`${VIEWER} .right-controls .btn-menu-toggle`);
  await user.click('.btn-menu.active .btn-menu-item', 'Output Device');
  await user.see(OUTPUT_POPUP);
  const outputRadio = await user.see(`${OUTPUT_POPUP} input[type="radio"][value="default-audiooutput"]`);
  outputRadio.click();
  await user.click('[data-testid="rtmp-output-save"]');
  await user.gone(OUTPUT_POPUP);
  await vi.waitFor(() => expect(document.querySelector(`${VIEWER} video`)?.sinkId).toBe('default-audiooutput'));

  // Forward the private channel invite link from the live viewer header.
  const forward = `${VIEWER} .media-viewer-buttons button[aria-label="Forward"]`;
  const mobileMenu = `${VIEWER} .media-viewer-topbar > .btn-menu-toggle`;
  expect(document.querySelector(mobileMenu)).toBeTruthy();
  await user.click(forward);
  await user.click('.popup-forward .selector-recipient-grid-card', 'Bob');
  await user.click('.popup-forward .popup-footer-button', 'Send');
  const forwarded = await server.request('messages.sendMessage');
  expect(forwarded.params.message).toMatch(/https:\/\/t\.me\/\+/);
  await user.see('.toast.is-visible');
  await user.click(`${VIEWER} .media-viewer-topbar`);
  await user.gone('.toast.is-visible');

  // Stop recording from the updated player menu (verifies record_video_active toggled to Stop Recording).
  await user.click(`${VIEWER} .right-controls .btn-menu-toggle`);
  await user.click('.btn-menu.active .btn-menu-item', 'Stop Recording');
  await server.request('phone.toggleGroupCallRecord', (p) => !p.pFlags?.start);

  // End Alice's broadcast cleanly.
  await user.click(`${VIEWER} .right-controls .btn-menu-toggle`);
  await user.click('.btn-menu.active .btn-menu-item', 'End Live Stream');
  await server.request('phone.discardGroupCall');
  await user.gone(VIEWER);

  // Join Bob's live stream, leave, and rejoin immediately without stale stream state.
  const {call: worldCall} = calls.create(worldChannel, bob.id, {rtmpStream: true});
  calls.join(worldCall, bob.id, peerUser(bob), {muted: true});

  await openChat(user, 'World Private');
  await user.see('.chat.active .pinned-live:not(.hide) .pinned-live-action-button', 'Join');
  await user.click('.chat.active .pinned-live-action-button', 'Join');
  const firstJoin = await server.request('phone.joinGroupCall', (p) => String(p.call.id) === String(worldCall.id));
  await user.see(VIEWER);
  await user.see(`${VIEWER} .left-controls-watching`, '2 watching');
  expect(document.querySelector(forward)).toBeNull();
  expect(document.querySelector(mobileMenu)).toBeNull();

  await user.click(`${VIEWER} .media-viewer-buttons > button:last-child`);
  await server.request('phone.leaveGroupCall', (p) => String(p.call.id) === String(worldCall.id));
  await user.gone(VIEWER);
  expect(sw.dispatched.filter((e) => e.type === 'leaveRtmpCall' && e.payload?.[0] === worldCall.id && e.payload?.[1] === true).length).toBeGreaterThanOrEqual(1);

  await user.click('.chat.active .pinned-live-action-button', 'Join');
  await server.request('phone.joinGroupCall', (p, req) => req !== firstJoin && String(p.call.id) === String(worldCall.id));
  await user.see(VIEWER);
  await user.see(`${VIEWER} .left-controls-watching`, '2 watching');

  // Broadcaster ends the stream while Alice is watching -> viewer closes and pinned plate hides.
  calls.discard(worldCall, bob.id);
  await user.gone(VIEWER);
  await user.see('.chat.active .pinned-live.hide');
}, 60_000);
