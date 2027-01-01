import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {settingsState} from '../../telegramApi/world/settings';
import {dismissToast, provideNextFile} from './helpers';

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
  0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
  0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82
]);

it('creates a managed bot with debounced username check and edits its profile, photo, usernames and commands link', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const botFather = world.addUser({firstName: 'BotFather', username: 'BotFather', bot: true});
  world.addUser({firstName: 'Taken', username: 'taken_namebot', bot: true});

  const testBot = world.addUser({firstName: 'Test Bot', username: 'test_editable_bot', bot: true});
  testBot.botCanEdit = true;
  testBot.ownerId = alice.id;
  testBot.usernames = [
    {_: 'username', pFlags: {editable: true, active: true}, username: 'test_editable_bot'},
    {_: 'username', pFlags: {active: true}, username: 'alpha_helper_bot'},
    {_: 'username', pFlags: {active: true}, username: 'beta_helper_bot'}
  ];
  settingsState(world, testBot.id).about = 'Initial bot about';

  world.send(botFather.id, peerUser(alice), {
    text: 'Tap below to create a bot:',
    replyMarkup: {
      _: 'replyInlineMarkup',
      rows: [{
        _: 'keyboardButtonRow',
        buttons: [{
          _: 'keyboardButtonRequestPeer',
          pFlags: {},
          text: 'Create Managed Bot',
          button_id: 1,
          peer_type: {
            _: 'requestPeerTypeCreateBot',
            pFlags: {bot_managed: true},
            suggested_name: 'Order Helper',
            suggested_username: 'order_helper'
          },
          max_quantity: 1
        }]
      }]
    }
  });
  world.send(testBot.id, peerUser(alice), {text: 'Hello from Test Bot'});

  const {user} = await boot({server, accounts: [alice]});

  // 1. Create a managed bot from BotFather's requestPeerTypeCreateBot button.
  await user.click('.chatlist-chat', 'BotFather');
  await user.see('.chat.tabs-tab.active .reply-markup-button', 'Create Managed Bot');
  await user.click('.chat.tabs-tab.active .reply-markup-button', 'Create Managed Bot');

  await user.see('[data-testid="create-bot-popup"]');
  expect((await user.see('[data-testid="create-bot-name"]')).value).toBe('Order Helper');
  expect((await user.see('[data-testid="create-bot-username"]')).value).toBe('order_helper');

  // Initial suggested username is checked after debounce.
  await server.request('bots.checkUsername', (p) => p.username === 'order_helperbot');
  await user.see('[data-testid="create-bot-submit"]:not([disabled])');

  // Invalid format (starts with digit / too short) fails locally without hitting server.
  await user.type('[data-testid="create-bot-username"]', '1bad');
  await user.see('[data-testid="create-bot-submit"][disabled]');
  await user.see('[data-testid="create-bot-popup"] .create-bot-caption.error');
  await user.type('[data-testid="create-bot-username"]', 'ab');
  await user.see('[data-testid="create-bot-submit"][disabled]');
  await user.see('[data-testid="create-bot-popup"] .create-bot-caption.error');

  // Taken username returns unavailable from bots.checkUsername.
  await user.type('[data-testid="create-bot-username"]', 'taken_name');
  await server.request('bots.checkUsername', (p) => p.username === 'taken_namebot');
  await user.see('[data-testid="create-bot-submit"][disabled]');
  await user.see('[data-testid="create-bot-popup"] .create-bot-caption.error');

  // Valid free username becomes submittable; test BOT_CREATE_LIMIT_EXCEEDED error then retry succeeds.
  await user.type('[data-testid="create-bot-name"]', 'Helper One');
  await user.type('[data-testid="create-bot-username"]', 'helper_one');
  await server.request('bots.checkUsername', (p) => p.username === 'helper_onebot');
  await user.see('[data-testid="create-bot-popup"] .create-bot-caption.success', 't.me/helper_onebot');
  await user.see('[data-testid="create-bot-submit"]:not([disabled])');

  server.failNext('bots.createBot', 'BOT_CREATE_LIMIT_EXCEEDED');
  await user.click('[data-testid="create-bot-submit"]');
  await server.request('bots.createBot');
  await dismissToast(user);
  await user.see('[data-testid="create-bot-popup"]');

  await user.click('[data-testid="create-bot-submit"]');
  const createReq = await server.request('bots.createBot', (p, req) => p.username === 'helper_onebot' && !req.error);
  expect(createReq.params.name).toBe('Helper One');
  const sendPeerReq = await server.request('messages.sendBotRequestedPeer');
  expect(sendPeerReq.params.button_id).toBe(1);
  await user.gone('[data-testid="create-bot-popup"]');

  // 2. Open editable Test Bot's info sidebar and click Edit to open EditBotTab.
  await user.click('.chatlist-chat', 'Test Bot');
  await user.see('.chat.tabs-tab.active .bubble .translatable-message', 'Hello from Test Bot');
  await user.click('.chat.tabs-tab.active .chat-utils button[aria-label="Toggle info sidebar"]');
  await user.see('#column-right .shared-media-container .sidebar-header .transition-item > button.btn-icon:not(.hide)');
  await user.click('#column-right .shared-media-container .sidebar-header .transition-item > button.btn-icon:not(.hide)');

  await user.see('[data-testid="edit-bot-tab"][data-ready="true"]');
  await server.request('bots.getBotInfo', (p) => p.bot?.user_id === testBot.id);
  expect((await user.see('[data-testid="edit-bot-name"]')).value).toBe('Test Bot');
  expect((await user.see('[data-testid="edit-bot-about"]')).value).toBe('Initial bot about');
  await user.see('[data-testid="edit-bot-botfather-intro"]');
  await user.see('[data-testid="edit-bot-botfather-commands"]');
  await user.see('[data-testid="edit-bot-botfather-settings"]');

  // Secondary usernames: toggle alpha_helper_bot inactive and reorder beta_helper_bot up.
  await user.click('[data-testid="edit-bot-secondary-alpha_helper_bot"]');
  await user.click('.popup-buttons .popup-button', 'Hide');
  await user.gone('.popup-confirmation');
  const toggleReq = await server.request('bots.toggleUsername');
  expect(toggleReq.params.username).toBe('alpha_helper_bot');
  expect(toggleReq.params.active).toBe(false);
  await user.see('[data-testid="edit-bot-secondary-alpha_helper_bot"]:not(.disabled)', 'inactive');

  await user.click('[data-testid="edit-bot-username-up-beta_helper_bot"]');
  const reorderReq = await server.request('bots.reorderUsernames');
  expect(reorderReq.params.order).toEqual(['test_editable_bot', 'beta_helper_bot']);

  // Edit name, about, upload bot avatar via Media Editor, check editable username, and save.
  await user.type('[data-testid="edit-bot-name"]', 'Renamed Bot');
  await user.type('[data-testid="edit-bot-about"]', 'Updated bot about');

  const cleanupFile = provideNextFile(new File([PNG_BYTES], 'bot.png', {type: 'image/png'}));
  try {
    await user.click('[data-testid="edit-bot-avatar"]');
    await user.click('.media-editor__finish-button:not([disabled])');
    await user.gone('.media-editor__overlay');
  } finally {
    cleanupFile();
  }

  await user.type('[data-testid="edit-bot-username"]', '1bad');
  await user.see('#edit-bot-username-status', 'invalid');
  await user.type('[data-testid="edit-bot-username"]', 'taken_namebot');
  await server.request('account.checkUsername', (p) => p.username === 'taken_namebot');
  await user.see('#edit-bot-username-status');
  await user.type('[data-testid="edit-bot-username"]', 'renamed_helper_bot');
  await server.request('account.checkUsername', (p) => p.username === 'renamed_helper_bot');
  await user.see('#edit-bot-username-status', 'available');

  await user.click('[data-testid="edit-bot-save"]:not([disabled])');
  const setInfoReq = await server.request('bots.setBotInfo');
  expect(setInfoReq.params.name).toBe('Renamed Bot');
  expect(setInfoReq.params.about).toBe('Updated bot about');
  const uploadBotPhotoReq = await server.request('photos.uploadProfilePhoto', (p) => p.bot?.user_id === testBot.id);
  expect(uploadBotPhotoReq.params.bot.user_id).toBe(testBot.id);
  await server.request('account.updateUsername', (p) => p.username === 'renamed_helper_bot');
  await user.gone('[data-testid="edit-bot-tab"]');

  // Reopen EditBotTab and verify updated name & about persisted on server.
  await user.click('#column-right .shared-media-container .sidebar-header .transition-item > button.btn-icon:not(.hide)');
  await user.see('[data-testid="edit-bot-tab"][data-ready="true"]');
  expect((await user.see('[data-testid="edit-bot-name"]')).value).toBe('Renamed Bot');
  expect((await user.see('[data-testid="edit-bot-about"]')).value).toBe('Updated bot about');
}, 60_000);
