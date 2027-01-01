import {until} from '../user';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {enableEffects} from '../../telegramApi/world/reactions';

async function chooseInScheduledMenu(user, text, item) {
  await user.contextMenu('.chat.active .bubble:not(.is-date) .message', text);
  await user.click('.chat-contextmenu.active .btn-menu-item', item);
}

it('schedules with repeat, sends silently and with an effect, and edits the scheduled list (M09)', async() => {
  const server = new TelegramServer();
  enableEffects(server.world, ['🔥', '🎉']);
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001', premium: true});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.send(bob.id, peerUser(alice), {text: 'Ping'});

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Bob');
  await user.see('.bubble .translatable-message', 'Ping');

  // 1. Pick a message effect, replace it with a second effect, remove it, then re-pick and send with effect.
  await user.type('.chat.active .input-message-input[data-peer-id]', 'Effect hello');
  await user.contextMenu('.chat.active .btn-send');
  await user.see('.menu-send.active .btn-menu-reactions-reaction');
  await user.click('.menu-send.active .btn-menu-reactions-reaction');
  await user.see('[data-testid="chat-composer-selected-effect"] .btn-send-effect');

  await user.contextMenu('.chat.active .btn-send');
  await user.see('.menu-send.active .btn-menu-item', 'Remove Effect');
  const effectButtons = document.querySelectorAll('.menu-send.active .btn-menu-reactions-reaction');
  expect(effectButtons.length).toBeGreaterThanOrEqual(2);
  effectButtons[1].click();
  await user.gone('.menu-send.active');

  await user.contextMenu('.chat.active .btn-send');
  await user.click('.menu-send.active .btn-menu-item', 'Remove Effect');
  await user.gone('.menu-send.active');
  await user.gone('[data-testid="chat-composer-selected-effect"] .btn-send-effect');

  await user.contextMenu('.chat.active .btn-send');
  await user.click('.menu-send.active .btn-menu-reactions-reaction');
  await user.see('[data-testid="chat-composer-selected-effect"] .btn-send-effect');
  await user.click('.chat.active .btn-send');
  await until(server, 'effect message sent', () =>
    server.requestsOf('messages.sendMessage').some((r) => r.params.message === 'Effect hello' && r.params.effect)
  );
  await user.see('.chat.active .bubble.is-out.is-sent .translatable-message', 'Effect hello');
  await until(server, 'input cleared after effect send', () =>
    !document.querySelector('.chat.active .input-message-input[data-peer-id]')?.textContent?.trim()
  );

  // 2. Send a message silently without sound via the send context menu.
  await user.type('.chat.active .input-message-input[data-peer-id]', 'Silent ping');
  await user.contextMenu('.chat.active .btn-send');
  await user.click('.menu-send.active .btn-menu-item', 'Send Without Sound');
  await until(server, 'silent message sent', () =>
    server.requestsOf('messages.sendMessage').some((r) => r.params.message === 'Silent ping' && r.params.pFlags?.silent)
  );
  await user.see('.chat.active .bubble.is-out.is-sent .translatable-message', 'Silent ping');
  await until(server, 'input cleared after silent send', () =>
    !document.querySelector('.chat.active .input-message-input[data-peer-id]')?.textContent?.trim()
  );

  // 3. Schedule a repeating message via SendMenu -> DatePickerPopup; verify Scheduled chat opens.
  await user.type('.chat.active .input-message-input[data-peer-id]', 'Daily standup');
  await user.contextMenu('.chat.active .btn-send');
  await user.click('.menu-send.active .btn-menu-item', 'Schedule Message');
  await user.see('.popup-date-picker-native.active');
  await user.click('.popup-date-picker-native.active .date-picker-repeat .standard-select-trigger');
  await user.click('.standard-select-menu .standard-select-option[data-value="86400"]');
  await user.click('.popup-date-picker-native.active [data-testid="date-picker-confirm"]');
  await user.gone('.popup-date-picker-native.active');
  await until(server, 'repeating scheduled message', () =>
    server.requestsOf('messages.sendMessage').some((r) =>
      r.params.message === 'Daily standup' &&
      r.params.schedule_date > 0 &&
      r.params.schedule_repeat_period === 86400
    )
  );
  await user.see('.chat.active .topbar', 'Scheduled Messages');
  await user.see('.chat.active .bubble:not(.is-date) .message', 'Daily standup');

  // 4. Schedule a second silent message directly inside the Scheduled Messages composer.
  await user.type('.chat.active .input-message-input[data-peer-id]', 'Second scheduled');
  await user.click('.chat.active .btn-send');
  await user.see('.popup-date-picker-native.active');
  await user.click('.popup-date-picker-native.active .date-picker-silent');
  await user.click('.popup-date-picker-native.active [data-testid="date-picker-confirm"]');
  await user.gone('.popup-date-picker-native.active');
  await user.see('.chat.active .bubble:not(.is-date) .message', 'Second scheduled');
  const second = await server.request('messages.sendMessage', (params) => params.message === 'Second scheduled');
  expect(second.params.pFlags.silent).toBe(true);

  // 5. Edit text and reschedule repeat period of a scheduled message, Send Now, and Delete from the scheduled list.
  await chooseInScheduledMenu(user, 'Daily standup', 'Edit');
  await user.see('.chat.active .input-message-input[data-peer-id]', 'Daily standup');
  await user.type('.chat.active .input-message-input[data-peer-id]', 'Edited standup');
  await user.click('.chat.active .btn-send');
  await until(server, 'scheduled edit text request', () =>
    server.requestsOf('messages.editMessage').some((r) => r.params.message === 'Edited standup')
  );
  await user.see('.chat.active .bubble:not(.is-date) .message', 'Edited standup');

  await chooseInScheduledMenu(user, 'Edited standup', 'Reschedule');
  await user.see('.popup-date-picker-native.active');
  await user.click('.popup-date-picker-native.active .date-picker-repeat .standard-select-trigger');
  await user.click('.standard-select-menu .standard-select-option[data-value="604800"]');
  await user.click('.popup-date-picker-native.active [data-testid="date-picker-confirm"]');
  await user.gone('.popup-date-picker-native.active');
  await until(server, 'scheduled reschedule request', () =>
    server.requestsOf('messages.editMessage').some((r) => r.params.schedule_repeat_period === 604800)
  );

  await chooseInScheduledMenu(user, 'Edited standup', 'Send Now');
  await user.see('.popup-send-now.active [data-testid="send-now-confirm"]');
  await user.click('.popup-send-now.active [data-testid="send-now-confirm"]');
  await user.gone('.popup-send-now.active');
  await server.request('messages.sendScheduledMessages');
  await user.gone('.chat.active .bubble:not(.is-date) .message', 'Edited standup');
  expect(server.world.history(alice.id, peerUser(bob))[0].message).toBe('Edited standup');

  await chooseInScheduledMenu(user, 'Second scheduled', 'Delete');
  await user.see('.popup-peer.active button', 'Delete');
  await user.click('.popup-peer.active button', 'Delete');
  await user.gone('.popup-peer.active');
  await server.request('messages.deleteScheduledMessages');
  await user.gone('.chat.active .bubble:not(.is-date) .message', 'Second scheduled');
  expect(server.world.scheduledHistory(alice.id, peerUser(bob))).toHaveLength(0);
});
