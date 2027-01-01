import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';

test('Alice sees her real muted state and an error message when the server refuses to unmute', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const group = server.world.addSupergroup({title: 'Voice Room', creator: alice, members: [bob]});
  server.world.send(bob.id, group.peer, {text: 'Join voice'});
  const calls = groupCallsOf(server);
  const {call} = calls.create(group, alice.id, {title: 'Voice Room'});
  calls.join(call, bob.id, peerUser(bob), {muted: true});
  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Voice Room');
  await user.click('.chat.active .pinned-group-call-action-button', 'Join');
  await server.request('phone.joinGroupCall');

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} p[role="status"]`, '2 participants');
  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);

  server.failNext('phone.editGroupCallParticipant', 'GROUPCALL_FORBIDDEN');
  await user.click(`${GROUP_CALL} .group-call-microphone-button[aria-label="Unmute"]`);
  await server.request('phone.editGroupCallParticipant');

  await user.see(`${GROUP_CALL}[data-mic-state="muted"]`);
  await user.see('.toast.is-visible', 'An error occurred');
  await user.click(GROUP_CALL);
  await user.gone('.toast.is-visible');

  // Camera refusal from device shows an error toast and keeps camera inactive.
  const origGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  const origGetDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(navigator.mediaDevices);
  try {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Device busy', 'NotReadableError'));
    await user.click(`${GROUP_CALL} button[aria-label="Camera"]`);
    await user.see('.toast.is-visible', 'An error occurred');
    await user.see(`${GROUP_CALL} button[aria-label="Camera"]:not(.active)`);
    await user.click(GROUP_CALL);
    await user.gone('.toast.is-visible');

    // Server refusal on camera rolls back local track and shows an error toast.
    navigator.mediaDevices.getUserMedia = origGetUserMedia;
    const prevEdits = new Set(server.requestsOf('phone.editGroupCallParticipant'));
    server.failNext('phone.editGroupCallParticipant', 'GROUPCALL_FORBIDDEN');
    await user.click(`${GROUP_CALL} button[aria-label="Camera"]`);
    await server.request('phone.editGroupCallParticipant', (_p, req) => !prevEdits.has(req));
    await user.see('.toast.is-visible', 'An error occurred');
    await user.see(`${GROUP_CALL} button[aria-label="Camera"]:not(.active)`);
    await user.click(GROUP_CALL);
    await user.gone('.toast.is-visible');

    // Cancelling the screen picker (NotAllowedError from getDisplayMedia) stays silent.
    let pickerAttempts = 0;
    navigator.mediaDevices.getDisplayMedia = () => {
      ++pickerAttempts;
      return Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
    };
    await user.click(`${GROUP_CALL} button[aria-label="Screen"]`);
    await vi.waitFor(() => expect(pickerAttempts).toBe(1));
    await vi.waitFor(() => expect(document.querySelector(`${GROUP_CALL} button[aria-label="Screen"].active`)).toBeNull());
    expect(document.querySelector('.toast.is-visible')).toBeNull();

    // Non-cancel failures from getDisplayMedia reach the error toast.
    navigator.mediaDevices.getDisplayMedia = () => Promise.reject(new DOMException('Capture error', 'NotReadableError'));
    await user.click(`${GROUP_CALL} button[aria-label="Screen"]`);
    await user.see('.toast.is-visible', 'An error occurred');
    await user.see(`${GROUP_CALL} button[aria-label="Screen"]:not(.active)`);
    await user.click(GROUP_CALL);
    await user.gone('.toast.is-visible');

    // Server refusal when stopping screen share shows an error toast.
    navigator.mediaDevices.getDisplayMedia = origGetDisplayMedia;
    await user.click(`${GROUP_CALL} button[aria-label="Screen"]`);
    await server.request('phone.joinGroupCallPresentation');
    await user.see(`${GROUP_CALL} button[aria-label="Screen"].active`);
    server.failNext('phone.leaveGroupCallPresentation', 'GROUPCALL_INVALID');
    await user.click(`${GROUP_CALL} button[aria-label="Screen"]`);
    await server.request('phone.leaveGroupCallPresentation');
    await user.see('.toast.is-visible', 'An error occurred');
  } finally {
    navigator.mediaDevices.getUserMedia = origGetUserMedia;
    navigator.mediaDevices.getDisplayMedia = origGetDisplayMedia;
  }
});
