import './browser';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {groupCallsOf} from '../../telegramApi/world/groupCalls';

const GROUP_CALL = '[data-testid="group-call-popup"]';
const SETTINGS = '[data-testid="call-settings-popup"]';

test('Alice joins a scheduled voice chat as her channel, starts it, sets title and volume, and shares the invite link', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.addChannel({title: 'Alice News', creator: alice});
  const group = server.world.addSupergroup({title: 'Town Hall', creator: alice, members: [bob]});
  server.world.send(bob.id, peerUser(alice), {text: 'Send me the link'});
  server.world.send(bob.id, group.peer, {text: 'When does it start?'});
  const {call} = groupCallsOf(server).create(group, alice.id, {
    title: 'Weekly Sync',
    scheduleDate: server.world.now + 3600
  });
  const {user} = await boot({server, accounts: [alice]});

  await openChat(user, 'Town Hall');

  // Join the scheduled voice chat as another identity (Alice News channel).
  await user.click('.chat-utils > .btn-menu-toggle:not(.hide)');
  await user.click('.btn-menu.active .btn-menu-item', 'Video Chat');
  await user.see('[data-testid="group-call-join-as-popup"]');
  await user.click('.group-call-join-as__row', 'Alice News');
  await user.click('[data-testid="group-call-join-as-popup"] button', 'Continue');

  const joinReq = await server.request('phone.joinGroupCall');
  expect(joinReq.params.join_as._).toBe('inputPeerChannel');
  await server.request('phone.saveDefaultGroupCallJoinAs');
  await user.gone('[data-testid="group-call-join-as-popup"]');

  await user.click('.topbar-call-title');
  await user.see(`${GROUP_CALL} h2`, 'Weekly Sync');

  await user.click('[data-testid="call-sender"]');
  await user.click('.group-call-join-as__row', 'Alice News');
  await user.click('[data-testid="group-call-join-as-popup"] button', 'Continue');
  const saved = await server.request('phone.saveDefaultSendAs');
  expect(saved.params.send_as).toEqual(joinReq.params.join_as);
  await user.see('[data-testid="call-sender"]', 'Alice News');
  await user.type('.group-call-chat__composer input[type="text"]', 'Welcome');
  await user.click('.group-call-chat__composer button[type="submit"]');
  expect((await server.request('phone.sendGroupCallMessage')).params.send_as).toEqual(saved.params.send_as);

  // Open Call Settings for scheduled start, output volume, title, and invite link.
  await user.click(`${GROUP_CALL} button[aria-label="Settings"]`);
  await user.see('[data-testid="call-settings-scheduled-panel"]');

  await user.click('[data-testid="call-settings-schedule-subscription"]');
  await server.request('phone.toggleGroupCallStartSubscription');
  await user.see('[data-testid="call-settings-schedule-subscription"]', 'Stop start notifications');

  await user.click('[data-testid="call-settings-start-scheduled"]:not(:disabled)');
  await server.request('phone.startScheduledGroupCall');
  await user.gone('[data-testid="call-settings-scheduled-panel"]');

  // Adjust speaker output volume and verify live <audio> element updates.
  const slider = await user.see('[data-testid="call-settings-output-volume"]');
  slider.value = '0.4';
  slider.dispatchEvent(new Event('input', {bubbles: true}));
  await user.see('[data-testid="call-settings-output-volume-section"]', '40%');
  expect(document.querySelector('.call-player audio').volume).toBe(0.4);

  // Verify device labels, toggle noise suppression persistently, and verify join-muted + server refusal rollback.
  await user.see('[data-testid="call-settings-speakers"]', 'Default');
  await user.see('[data-testid="call-settings-microphone"]', 'Default');

  const noiseInput = await user.see('[data-testid="call-settings-noise-suppression"] input');
  expect(noiseInput.checked).toBe(true);
  await user.click('[data-testid="call-settings-noise-suppression"] input');
  await vi.waitFor(() => expect(noiseInput.checked).toBe(false));

  const joinMutedInput = await user.see('[data-testid="call-settings-join-muted"] input');
  expect(joinMutedInput.checked).toBe(false);
  await user.click('[data-testid="call-settings-join-muted"] input');
  const toggleMutedReq = await server.request('phone.toggleGroupCallSettings');
  expect(toggleMutedReq.params.join_muted).toBe(true);
  await vi.waitFor(() => expect(joinMutedInput.checked).toBe(true));

  const prevSettingReqs = new Set(server.requestsOf('phone.toggleGroupCallSettings'));
  server.failNext('phone.toggleGroupCallSettings', 'GROUPCALL_FORBIDDEN');
  await user.click('[data-testid="call-settings-join-muted"] input');
  const failedToggleReq = await server.request('phone.toggleGroupCallSettings', (_p, req) => !prevSettingReqs.has(req));
  expect(failedToggleReq.error?.type).toBe('GROUPCALL_FORBIDDEN');
  await vi.waitFor(() => expect(joinMutedInput.checked).toBe(true));

  // Reopen Call Settings to verify noise suppression and join-muted state persist.
  await user.click('.call-settings-popup .btn-icon.popup-close');
  await user.gone(SETTINGS);
  await user.click(`${GROUP_CALL} button[aria-label="Settings"]`);
  await user.see(SETTINGS);
  expect((await user.see('[data-testid="call-settings-noise-suppression"] input')).checked).toBe(false);
  expect((await user.see('[data-testid="call-settings-join-muted"] input')).checked).toBe(true);

  // Edit voice chat title.
  await user.type(`${SETTINGS} input[data-call-title="true"]:not(:disabled)`, 'Release Planning');
  await user.click(`${SETTINGS} .call-settings-title-save:not(:disabled)`, 'Save');
  await server.request('phone.editGroupCallTitle');
  await user.see(`${GROUP_CALL} h2`, 'Release Planning');

  // Toggle in-call messages enabled and invite Bob directly to the voice chat.
  await user.see(`${SETTINGS} input[data-call-title="true"]:not(:disabled)`);
  const messagesInput = await user.see('[data-testid="call-settings-messages-enabled"] input');
  expect(messagesInput.checked).toBe(true);
  messagesInput.click();
  const msgToggleReq = await server.request('phone.toggleGroupCallSettings', (p) => p.messages_enabled === false);
  expect(msgToggleReq.params.messages_enabled).toBe(false);

  // Share invite link to Bob and invite him directly via phone.inviteToGroupCall.
  await user.click('[data-testid="call-settings-invite-members"]:not(:disabled)');
  await user.click('.popup-forward .chatlist-chat', 'Bob');
  await user.click('.popup-forward .popup-footer-button', 'Send');
  const inviteUsersReq = await server.request('phone.inviteToGroupCall');
  expect(inviteUsersReq.params.users.map((u) => u.user_id)).toEqual([bob.id]);
  await user.see('.call-settings-invite-summary', '1 members invited');
  await user.gone('.popup-forward');

  await user.click('[data-testid="call-settings-share-invite"]');
  const inviteReq = await server.request('phone.exportGroupCallInvite');
  expect(inviteReq.params.call.id).toBe(call.id);
  await user.click('.popup-forward .selector-recipient-grid-card', 'Bob');
  await user.click('.popup-forward .popup-footer-button', 'Send');
  const sentInvite = await server.request('messages.sendMessage');
  expect(sentInvite.params.message).toContain(`https://t.me/+gc-${call.id}`);
});
