import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

it('updates availability, freeze banner, and bio limit live on server config switch', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  world.addUser({firstName: 'Spam Info Bot', username: 'SpamBot', bot: true, phone: '42777'});
  world.appConfig = {
    about_length_limit_default: 70,
    premium_purchase_blocked: false,
    freeze_since_date: 0,
    premium_promo_order: ['double_limits']
  };

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.sidebar-header .btn-menu-toggle');
  await user.see('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-row-premium"]');
  await user.click('[data-testid="settings-profile-edit"]');
  await user.see('[data-testid="edit-profile-tab"][data-ready="true"]');
  expect((await user.see('[data-testid="edit-profile-bio"]')).getAttribute('maxlength')).toBe('70');

  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');
  await user.see('[data-testid="settings-overview"]');
  await user.click('.sidebar-slider-item:last-child .sidebar-close-button');

  world.appConfig = {
    ...world.appConfig,
    about_length_limit_default: 120,
    premium_purchase_blocked: true,
    freeze_since_date: world.now - 60,
    freeze_until_date: world.now + 86400,
    freeze_appeal_url: 'https://t.me/SpamBot'
  };
  world.publish(alice.id, {_: 'updateConfig'});
  await server.request('help.getAppConfig', (params) => Number(params.hash) !== 0);

  await user.see('[data-testid="pending-suggestion"]', 'Your account is frozen');
  await user.click('[data-testid="pending-suggestion"]');
  await user.see('[data-testid="frozen-popup-content"]', 'Your Account is Frozen');
  const appealLink = await user.see('[data-testid="frozen-popup-content"] .frozen-row-subtitle a');
  expect(appealLink.innerText || appealLink.textContent).toBe('@SpamBot');
  await user.click('[data-testid="frozen-ok-button"]');
  await user.gone('[data-testid="frozen-popup-content"]');

  await user.click('.sidebar-header .btn-menu-toggle');
  await user.see('.btn-menu.active .btn-menu-item', 'Settings');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-overview"]');
  await user.gone('[data-testid="settings-row-premium"]');
  await user.click('[data-testid="settings-profile-edit"]');
  await user.see('[data-testid="edit-profile-tab"][data-ready="true"]');
  expect((await user.see('[data-testid="edit-profile-bio"]')).getAttribute('maxlength')).toBe('120');
});
