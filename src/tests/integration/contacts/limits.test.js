import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';

it('renders session limits in limit popup, premium popup, and bio maxlength in edit profile', async() => {
  const server = new TelegramServer();
  const {world} = server;
  world.appConfig = {
    about_length_limit_default: 70,
    about_length_limit_premium: 140,
    channels_limit_default: 500,
    channels_limit_premium: 1000,
    dialog_filters_limit_default: 10,
    dialog_filters_limit_premium: 20,
    dialogs_pinned_limit_default: 1,
    dialogs_pinned_limit_premium: 2,
    channels_public_limit_default: 10,
    channels_public_limit_premium: 20,
    saved_gifs_limit_default: 200,
    saved_gifs_limit_premium: 400,
    stickers_faved_limit_default: 5,
    stickers_faved_limit_premium: 10,
    caption_length_limit_default: 1024,
    caption_length_limit_premium: 4096,
    dialog_filters_chats_limit_default: 100,
    dialog_filters_chats_limit_premium: 200,
    upload_max_fileparts_default: 4000,
    upload_max_fileparts_premium: 8000,
    premium_promo_order: ['double_limits', 'more_upload']
  };
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = world.addUser({firstName: 'Bob', phone: '15550100002'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
  world.send(bob.id, peerUser(alice), {text: 'First thread'});
  world.send(carol.id, peerUser(alice), {text: 'Second thread'});

  const {user} = await boot({server, accounts: [alice]});

  await user.contextMenu('.chatlist-chat', 'Bob');
  await user.see('.btn-menu.active .btn-menu-item', 'Pin');
  await user.click('.btn-menu.active .btn-menu-item', 'Pin');
  await server.request('messages.toggleDialogPin');
  await user.gone('.btn-menu.active');

  await user.contextMenu('.chatlist-chat', 'Carol');
  await user.see('.btn-menu.active .btn-menu-item', 'Pin');
  await user.click('.btn-menu.active .btn-menu-item', 'Pin');

  await user.see('.popup-limit', 'Increase Limit');
  await user.click('.popup-limit .popup-button', 'Increase Limit');

  await user.see('.popup-premium .limits-list .limit', '500');
  await user.see('.popup-premium .limits-list .limit', '1000');
  await user.click('.popup-premium .premium-feature-tab .back-button');
  await user.see('.popup-premium .popup-premium-features-container .row', '4 GB');
  await user.click('.popup-premium .popup-close');
  await user.gone('.popup-premium');

  await user.click('.sidebar-header .btn-menu-toggle');
  await user.see('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-profile-edit"]');
  await user.click('[data-testid="settings-profile-edit"]');
  await user.see('[data-testid="edit-profile-tab"][data-ready="true"]');
  const bio = await user.see('[data-testid="edit-profile-bio"]');
  expect(bio.getAttribute('maxlength')).toBe('70');
});
