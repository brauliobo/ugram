import {boot} from '../app';
import {openChat} from '../chat';
import {TelegramServer} from '../../telegramApi/server';

it('lists, creates, renames, reorders, deletes quick replies, and sends a multi-message shortcut from chat input', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  world.send(bob.id, {_: 'peerUser', user_id: alice.id}, {text: 'Hi Alice'});

  const account = world.account(alice.id);
  const msg1Id = ++account.nextMessageId;
  const multi1Id = ++account.nextMessageId;
  const multi2Id = ++account.nextMessageId;
  const extraId = ++account.nextMessageId;
  account.quickReplies = [
    {
      shortcutId: 1,
      shortcut: 'hello',
      messages: [
        {
          _: 'message',
          pFlags: {out: true},
          id: msg1Id,
          peer_id: {_: 'peerUser', user_id: alice.id},
          date: world.now,
          message: 'Hello there!'
        }
      ]
    },
    {
      shortcutId: 10,
      shortcut: 'multi',
      messages: [
        {
          _: 'message',
          pFlags: {out: true},
          id: multi1Id,
          peer_id: {_: 'peerUser', user_id: alice.id},
          date: world.now,
          message: '',
          media: {_: 'messageMediaPhoto', pFlags: {}, photo: world.files.media.photo()}
        },
        {
          _: 'message',
          pFlags: {out: true},
          id: multi2Id,
          peer_id: {_: 'peerUser', user_id: alice.id},
          date: world.now,
          message: 'Second line'
        },
        {
          _: 'message',
          pFlags: {out: true},
          id: extraId,
          peer_id: {_: 'peerUser', user_id: alice.id},
          date: world.now,
          message: 'Old line'
        }
      ]
    }
  ];

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('[data-testid="settings-row-business"]');

  await user.see('[data-testid="business-row-quick-replies-value"]', '2');
  await user.click('[data-testid="business-row-quick-replies"]');

  await user.see('[data-testid="quick-reply-item-1"]', '/hello');
  await user.see('[data-testid="quick-reply-item-1"]', 'Hello there!');

  await user.click('[data-testid="quick-reply-edit-10"]');
  const item = '[data-testid="quick-reply-item-10"]';
  await user.see(item, 'Old line');
  await user.see(item + ' .business-item-subtitle', 'Photo');
  await user.click(item + ' button[aria-label="Delete message"]');
  await user.click('.popup-confirmation .popup-button', 'Delete');
  const deleted = await server.request('messages.deleteQuickReplyMessages');
  expect(deleted.params).toMatchObject({shortcut_id: 10, id: [multi1Id]});
  await user.gone(item + ' .business-item-subtitle', 'Photo');
  await user.click(item + ' button', 'Cancel');
  await user.see(item, 'Old line');

  await user.type('[data-testid="quick-reply-new-shortcut"]', '/thanks');
  await user.type('[data-testid="quick-reply-new-message"]', 'Thank you!');
  await user.click('[data-testid="quick-reply-create-btn"]:not(:disabled)');

  await server.request('messages.sendMessage', (params) => params.quick_reply_shortcut?.shortcut === 'thanks');
  await user.see('[data-testid="quick-reply-item-11"]', '/thanks');
  await user.see('[data-testid="quick-reply-item-11"]', 'Thank you!');
  await user.see('[data-testid="quick-reply-move-up-11"]:not(:disabled)');
  await user.see('.toast');
  await user.click('[data-testid="quick-replies-tab"]');
  await user.gone('.toast');

  await user.click('[data-testid="quick-reply-move-up-11"]');
  const reorderReq = await server.request('messages.reorderQuickReplies');
  expect(reorderReq.params.order).toEqual([1, 11, 10]);
  await user.see('[data-testid="quick-reply-edit-1"]:not(:disabled)');

  await user.click('[data-testid="quick-reply-edit-1"]');
  await user.type('[data-testid="quick-reply-edit-input-1"]', 'welcome');
  await user.click('[data-testid="quick-reply-edit-save-1"]');
  await server.request('messages.editQuickReplyShortcut', (params) => params.shortcut_id === 1 && params.shortcut === 'welcome');
  await user.see('[data-testid="quick-reply-item-1"]', '/welcome');
  await user.see('[data-testid="quick-reply-delete-11"]:not(:disabled)');
  await user.see('.toast');
  await user.click('[data-testid="quick-replies-tab"]');
  await user.gone('.toast');

  await user.click('[data-testid="quick-reply-delete-11"]');
  await server.request('messages.deleteQuickReplyShortcut', (params) => params.shortcut_id === 11);
  await user.gone('[data-testid="quick-reply-item-11"]');

  // Send a multi-message quick reply from chat input and verify all message IDs are fetched and sent.
  await user.click('#column-left .tabs-tab.active .sidebar-close-button');
  await user.gone('[data-testid="quick-replies-tab"]');
  await user.click('#column-left .tabs-tab.active .sidebar-close-button');
  await user.gone('[data-testid="telegram-business-tab"]');
  await user.click('#column-left .tabs-tab.active .sidebar-close-button');
  await user.gone('[data-testid="settings-overview"]');
  await openChat(user, 'Bob');
  await user.type('.input-message-input[data-peer-id]', '/mul');
  await user.click('[data-testid="quick-reply-suggestion-10"]');

  const sendReq = await server.request('messages.sendQuickReplyMessages', (params) => params.shortcut_id === 10);
  expect(sendReq.params.id).toEqual([multi2Id, extraId]);
  await user.see('.bubble.is-out.is-sent .translatable-message', 'Old line');
  await user.see('.bubble.is-out.is-sent .translatable-message', 'Second line');
});
