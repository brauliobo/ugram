import './browser';
import {setMediaDevices} from '../../fakes/media';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';
import {DEVICES, keyEvent, openSpeakersAndCamera} from './devices';

test('Alice uses Push-to-Talk and in-call CallSettingsPopup device pickers during a voice chat', async() => {
  setMediaDevices(DEVICES, {notify: false});
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = server.world.addSupergroup({title: 'PTT Voice Room', creator: alice, members: [bob]});
  server.world.send(bob.id, group.peer, {text: 'Ready to talk'});
  const calls = groupCallsOf(server);
  const {call} = calls.create(group, alice.id, {title: 'PTT Voice Room'});
  calls.join(call, bob.id, peerUser(bob), {muted: true});

  const {user} = await boot({server, accounts: [alice]});

  // Enable Push-to-Talk with KeyV + 200ms release delay from Settings first.
  await openSpeakersAndCamera(user);
  const pttToggle = await user.see('[data-testid="speakers-camera-ptt-enabled"]');
  pttToggle.click();
  await vi.waitFor(() => expect(pttToggle.checked).toBe(true));
  await user.click('[data-testid="speakers-camera-ptt-shortcut"]');
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v'}));
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'V');
  await user.click('[data-testid="speakers-camera-ptt-delay"]');
  await user.click('.standard-select-menu [data-value="200"]');
  await user.click('#column-left .sidebar-slider-item:last-child .sidebar-close-button');
  await user.gone('[data-testid="speakers-camera-settings"]');
  await user.click('#column-left .sidebar-slider-item:last-child .sidebar-close-button');

  await openChat(user, 'PTT Voice Room');
  await user.click('.chat.active .pinned-group-call-action-button', 'Join');
  await server.request('phone.joinGroupCall');
  await user.see('.pinned-call:not(.hide) .topbar-call-status', '2 participants');
  await user.click('.topbar-call-title');
  await user.see('[data-testid="group-call-popup"][data-mic-state="muted"]');

  // Holding V unmutes; repeat keydown is ignored; releasing while blurred mutes immediately.
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v'}));
  const firstUnmute = await server.request('phone.editGroupCallParticipant', (p) => p.muted === false);
  expect(firstUnmute.params.muted).toBe(false);
  await user.see('[data-testid="group-call-popup"][data-mic-state="unmuted"]');
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v', repeat: true}));
  window.dispatchEvent(new Event('blur'));
  const blurMute = await server.request('phone.editGroupCallParticipant', (p, req) => req !== firstUnmute && p.muted === true);
  expect(blurMute.params.muted).toBe(true);
  await user.see('[data-testid="group-call-popup"][data-mic-state="muted"]');

  // Plain key inside editable chat composer is ignored.
  const composerInput = await user.see('.group-call-chat__composer input[type="text"]');
  composerInput.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v'}));
  expect(document.querySelector('[data-testid="group-call-popup"]').dataset.micState).toBe('muted');

  // Fake timers verify 200ms release delay & re-press hold cancellation.
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v'}));
  await server.request('phone.editGroupCallParticipant', (p, req) => req !== firstUnmute && p.muted === false);
  await user.see('[data-testid="group-call-popup"][data-mic-state="unmuted"]');

  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
  window.dispatchEvent(keyEvent('keyup', {code: 'KeyV', key: 'v'}));
  await vi.advanceTimersByTimeAsync(150);
  expect(document.querySelector('[data-testid="group-call-popup"]').dataset.micState).toBe('unmuted');
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v'}));
  await vi.advanceTimersByTimeAsync(300);
  expect(document.querySelector('[data-testid="group-call-popup"]').dataset.micState).toBe('unmuted');
  window.dispatchEvent(keyEvent('keyup', {code: 'KeyV', key: 'v'}));
  await vi.advanceTimersByTimeAsync(200);
  vi.useRealTimers();
  await server.request('phone.editGroupCallParticipant', (p, req) => req !== blurMute && p.muted === true);
  await user.see('[data-testid="group-call-popup"][data-mic-state="muted"]');

  // Open in-call CallSettingsPopup and exercise speaker, microphone, and camera pickers + preview.
  await user.click('[data-testid="group-call-popup"] button[aria-label="Settings"]');
  await user.see('[data-testid="call-settings-popup"][data-mode="group"]');

  await user.see('[data-testid="call-settings-end"]', 'End Video Chat');
  await user.see('[data-testid="call-settings-microphone-meter"]');
  async function pickDevice(row, kind, id, label) {
    const selector = `[data-testid="call-settings-${row}"]`;
    await user.click(selector);
    const popup = `[data-testid="rtmp-output-popup"][data-device-kind="${kind}"]`;
    await user.click(`${popup} input[type="radio"][value="${id}"]`);
    await user.click('[data-testid="rtmp-output-save"]');
    await user.gone(popup);
    await user.see(selector, label);
  }

  await pickDevice('speakers', 'audiooutput', 'speaker-b', 'Display speakers');
  await vi.waitFor(() => expect(document.querySelector('.call-player audio').sinkId).toBe('speaker-b'));
  await pickDevice('microphone', 'audioinput', 'mic-b', 'USB microphone');
  await pickDevice('camera', 'videoinput', 'cam-back', 'Document camera');
  const callCamPreview = await user.see('[data-testid="call-settings-camera-preview"] video');
  await vi.waitFor(() => {
    expect(callCamPreview.srcObject?.getVideoTracks()[0]?.getSettings().deviceId).toBe('cam-back');
    expect(callCamPreview.classList.contains('call-video-mirror')).toBe(false);
  });

  // Leaving call cleans up Push-to-Talk listener so subsequent KeyV does nothing.
  await user.click('.call-settings-popup .btn-icon.popup-close');
  await user.gone('[data-testid="call-settings-popup"]');
  await user.click('[data-testid="group-call-popup"] button[aria-label="Leave"]');
  await user.click('.popup-end-video-chat button', 'Leave');
  await server.request('phone.leaveGroupCall');
  await user.gone('[data-testid="group-call-popup"]');
  const editsBeforeKey = server.requestsOf('phone.editGroupCallParticipant').length;
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyV', key: 'v'}));
  expect(server.requestsOf('phone.editGroupCallParticipant').length).toBe(editsBeforeKey);
});
