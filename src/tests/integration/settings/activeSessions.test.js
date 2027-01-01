import {boot} from '../app';
import {TelegramServer} from '../../telegramApi/server';

it('displays session count, active sessions, and TTL in settings and updates TTL / terminates a session', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const account = world.account(alice.id);
  account.authorizationTtlDays = 90;
  account.authorizations = [
    {
      _: 'authorization',
      pFlags: {current: true},
      hash: 0,
      device_model: 'Browser',
      platform: 'web',
      system_version: 'Linux',
      api_id: 1,
      app_name: 'Telegram Web',
      app_version: '1.0',
      date_created: world.now,
      date_active: world.now,
      ip: '192.0.2.1',
      country: 'US',
      region: ''
    },
    {
      _: 'authorization',
      pFlags: {},
      hash: 4242,
      device_model: 'MacBook Pro',
      platform: 'macOS',
      system_version: '15.0',
      api_id: 2,
      app_name: 'Telegram Desktop',
      app_version: '5.1',
      date_created: world.now - 3600,
      date_active: world.now - 60,
      ip: '192.0.2.2',
      country: 'DE',
      region: ''
    }
  ];

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.sidebar-tools-button');
  await user.click('.btn-menu.active .btn-menu-item', 'Settings');
  await user.see('[data-testid="settings-row-active-sessions"]', '2');
  await user.click('[data-testid="settings-row-active-sessions"]');

  await user.see('[data-testid="active-sessions-current-section"]', 'Telegram Web');
  await user.see('[data-testid="active-sessions-other-section"]', 'Telegram Desktop');
  const ttlSelect = await user.see('[data-testid="active-sessions-ttl-select"][data-value="90"]');

  ttlSelect.click();
  await user.click('.standard-select-menu [data-value="30"]');
  const ttlReq = await server.request('account.setAuthorizationTTL', (params) => params.authorization_ttl_days === 30);
  expect(ttlReq.params.authorization_ttl_days).toBe(30);
  await user.see('[data-testid="active-sessions-ttl-select"][data-value="30"]');

  await user.click('[data-testid="active-sessions-other-section"] [data-testid="active-session-row"]');
  await user.click('[data-testid="active-sessions-terminate-dialog-confirm"]');
  const resetReq = await server.request('account.resetAuthorization');
  expect(String(resetReq.params.hash)).toBe('4242');
  await user.gone('[data-testid="active-sessions-other-section"]');
});
