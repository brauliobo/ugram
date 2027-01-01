import './browser';
import {setMediaDevices, setMicrophoneSignal} from '../../fakes/media';
import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';
import {DEVICES, keyEvent, openSpeakersAndCamera} from './devices';

test('Alice configures speakers, microphone meter, camera preview, error retry, stale unplug, and Push-to-Talk in Settings', async() => {
  setMediaDevices(DEVICES, {notify: false});
  setMicrophoneSignal(128);

  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const {user} = await boot({server, accounts: [alice]});

  await openSpeakersAndCamera(user);

  // Device labels default to Default while real devices are enumerated and meter reads live input.
  await user.see('[data-testid="speakers-camera-output"]', 'Default');
  await user.see('[data-testid="speakers-camera-microphone"]', 'Default');
  await user.see('[data-testid="speakers-camera-camera"]', 'Default');

  const meterFill = await user.see('[data-testid="speakers-camera-meter"] .microphone-level-meter__fill');
  await vi.waitFor(() => expect(parseFloat(meterFill.style.width)).toBeCloseTo(128 / 255 * 100, 1));
  setMicrophoneSignal(64);
  await vi.waitFor(() => expect(parseFloat(meterFill.style.width)).toBeCloseTo(64 / 255 * 100, 1));

  // Camera preview starts automatically and mirrors front-facing cameras.
  let previewVideo = await user.see('[data-testid="speakers-camera-preview"] video');
  await vi.waitFor(() => expect(previewVideo.srcObject).toBeTruthy());
  expect(previewVideo.classList.contains('call-video-mirror')).toBe(true);

  // Select speaker, microphone, and back camera through the picker dialogs.
  await user.click('[data-testid="speakers-camera-output"]');
  await user.see('[data-testid="speakers-camera-picker"][role="dialog"]');
  await user.click('[data-testid="speakers-camera-picker-device-speaker-b"]');
  await user.gone('[data-testid="speakers-camera-picker"]');
  await user.see('[data-testid="speakers-camera-output"]', 'Display speakers');

  navigator.mediaDevices.denied.add('audio');
  await user.click('[data-testid="speakers-camera-microphone"]');
  await user.click('[data-testid="speakers-camera-picker-device-mic-b"]');
  await user.see('[data-testid="microphone-level-meter"][title]');
  expect(document.querySelector('[data-testid="microphone-level-meter"]').title).toContain('Permission denied');
  navigator.mediaDevices.denied.delete('audio');
  const prevPreviewTrack = previewVideo.srcObject.getVideoTracks()[0];
  await user.click('[data-testid="speakers-camera-microphone"]');
  await user.click('[data-testid="speakers-camera-picker-device-mic-a"]');
  await user.gone('[data-testid="speakers-camera-picker"]');
  await user.see('[data-testid="speakers-camera-microphone"]', 'Desk microphone');
  await user.see('[data-testid="microphone-level-meter"]:not([title])');
  await vi.waitFor(() => {
    expect(navigator.mediaDevices.requests.some((r) => r.audio?.deviceId?.exact === 'mic-a')).toBe(true);
  });

  await user.click('[data-testid="speakers-camera-camera"]');
  await user.click('[data-testid="speakers-camera-picker-device-cam-back"]');
  await user.gone('[data-testid="speakers-camera-picker"]');
  await user.see('[data-testid="speakers-camera-camera"]', 'Document camera');
  await vi.waitFor(() => {
    previewVideo = document.querySelector('[data-testid="speakers-camera-preview"] video');
    const track = previewVideo?.srcObject?.getVideoTracks()[0];
    expect(track?.getSettings().deviceId).toBe('cam-back');
    expect(previewVideo.classList.contains('call-video-mirror')).toBe(false);
    expect(prevPreviewTrack.readyState).toBe('ended');
  });

  // Unplugging the currently selected speaker while its picker is open falls back to Default and restores focus on Escape.
  await user.click('[data-testid="speakers-camera-output"]');
  await user.see('[data-testid="speakers-camera-picker"]');
  setMediaDevices(DEVICES.filter((d) => d.deviceId !== 'speaker-b'));
  const defaultRadio = await user.see('[data-testid="speakers-camera-picker-default"] input');
  await vi.waitFor(() => expect(defaultRadio.checked).toBe(true));
  document.querySelector('[data-testid="speakers-camera-picker"]').dispatchEvent(keyEvent('keydown', {key: 'Escape', code: 'Escape'}));
  await user.gone('[data-testid="speakers-camera-picker"]');
  await user.see('[data-testid="speakers-camera-output"]', 'Default');

  // Camera permission denial surfaces preview error alert and recovers cleanly on Retry.
  navigator.mediaDevices.denied.add('video');
  await user.click('[data-testid="speakers-camera-camera"]');
  await user.click('[data-testid="speakers-camera-picker-device-cam-front"]');
  await user.see('[data-testid="speakers-camera-preview-error"]', 'Permission denied');
  navigator.mediaDevices.denied.delete('video');
  await user.click('[data-testid="speakers-camera-preview-error"] button');
  await user.see('[data-testid="speakers-camera-preview"] video');

  navigator.mediaDevices.enumerationError = new DOMException('Document inactive', 'InvalidStateError');
  setMediaDevices(DEVICES);
  await user.see('[data-testid="speakers-camera-devices-error"]', 'Document inactive');
  navigator.mediaDevices.enumerationError = undefined;
  await user.click('[data-testid="speakers-camera-devices-error"] button');
  await user.gone('[data-testid="speakers-camera-devices-error"]');

  // Output volume slider updates percentage indicator.
  const volSlider = await user.see('[data-testid="speakers-camera-output-volume"]');
  volSlider.value = '0.65';
  volSlider.dispatchEvent(new Event('input', {bubbles: true}));
  await user.see('[data-testid="speakers-camera-output-volume-value"]', '65%');

  // Accept Calls toggle syncs with account.changeAuthorizationSettings and rolls back on RPC error.
  const acceptCalls = await user.see('[data-testid="speakers-camera-accept-calls"]');
  expect(acceptCalls.checked).toBe(true);
  acceptCalls.click();
  const disableReq = await server.request('account.changeAuthorizationSettings', (p) => p.call_requests_disabled === true);
  expect(disableReq.params.call_requests_disabled).toBe(true);
  await vi.waitFor(() => expect(acceptCalls.checked).toBe(false));
  await vi.waitFor(() => expect(acceptCalls.disabled).toBe(false));

  const prevAuthReqs = new Set(server.requestsOf('account.changeAuthorizationSettings'));
  server.failNext('account.changeAuthorizationSettings', 'HASH_INVALID');
  acceptCalls.click();
  const failedAuthReq = await server.request('account.changeAuthorizationSettings', (_p, req) => !prevAuthReqs.has(req));
  expect(failedAuthReq.error?.type).toBe('HASH_INVALID');
  await user.see('[data-testid="speakers-camera-auth-error"]');
  await vi.waitFor(() => expect(acceptCalls.checked).toBe(false));

  // Push-to-Talk settings: toggle, ignore modifier-only / cancel on Escape, capture Ctrl+M, delay 500 ms, reset.
  const pttToggle = await user.see('[data-testid="speakers-camera-ptt-enabled"]');
  expect(pttToggle.checked).toBe(false);
  pttToggle.click();
  await vi.waitFor(() => expect(pttToggle.checked).toBe(true));

  await user.click('[data-testid="speakers-camera-ptt-shortcut"]');
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Press keys...');
  window.dispatchEvent(keyEvent('keydown', {code: 'ControlLeft', key: 'Control', ctrlKey: true}));
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Press keys...');
  window.dispatchEvent(keyEvent('keydown', {code: 'Escape', key: 'Escape'}));
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Space');

  await user.click('[data-testid="speakers-camera-ptt-shortcut"]');
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Press keys...');
  window.dispatchEvent(keyEvent('keydown', {code: 'KeyM', key: 'm', ctrlKey: true}));
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Ctrl + M');

  await user.click('[data-testid="speakers-camera-ptt-delay"]');
  await user.click('.standard-select-menu [data-value="500"]');

  // Leaving tab cleans up preview tracks; reopening with missing cam-front self-heals stale cameraId while keeping mic-a.
  const currentCamTrack = document.querySelector('[data-testid="speakers-camera-preview"] video').srcObject.getVideoTracks()[0];
  await user.click('#column-left .sidebar-slider-item:last-child .sidebar-close-button');
  await user.gone('[data-testid="speakers-camera-settings"]');
  expect(currentCamTrack.readyState).toBe('ended');

  setMediaDevices(DEVICES.filter((d) => d.deviceId !== 'cam-front' && d.deviceId !== 'speaker-b'), {notify: false});
  await user.click('[data-testid="settings-row-speakers"]');
  await user.see('[data-testid="speakers-camera-settings"]');
  await user.see('[data-testid="speakers-camera-camera"]', 'Default');
  await user.see('[data-testid="speakers-camera-microphone"]', 'Desk microphone');
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Ctrl + M');

  await user.click('[data-testid="speakers-camera-ptt-reset"]');
  await user.see('[data-testid="speakers-camera-ptt-shortcut"]', 'Space');
});
