import {settingsState} from '../../telegramApi/world/settings';
import {openPrivacy} from './security';

it('disconnects one website, then all remaining websites, only after confirmation', async() => {
  const {server, user} = await openPrivacy((world, alice) => {
    const bot = world.addUser({firstName: 'News', username: 'news_bot', bot: true});
    settingsState(world, alice.id).webAuthorizations = ['news.example.com', 'books.example.com'].map((domain, index) => ({
      _: 'webAuthorization',
      hash: 21 + index,
      bot_id: bot.id,
      domain,
      browser: 'Browser',
      platform: 'Linux',
      date_created: world.now,
      date_active: world.now,
      ip: '192.0.2.1',
      region: 'US'
    }));
  });
  await user.click('[data-testid=privacy-row-web-sessions]');
  const row = '[data-testid=active-web-session-row]';
  await user.click(row, 'news.example.com');
  await user.see('[data-testid=active-web-sessions-terminate-dialog]');
  expect(server.requestsOf('account.resetWebAuthorization')).toHaveLength(0);
  await user.click('[data-testid=active-web-sessions-terminate-dialog-confirm]');
  expect(String((await server.request('account.resetWebAuthorization')).params.hash)).toBe('21');
  await user.gone(row, 'news.example.com');
  await user.see(row, 'books.example.com');
  await user.click('[data-testid=active-web-sessions-terminate-all]');
  await user.click('[data-testid=active-web-sessions-terminate-all-dialog-confirm]');
  await server.request('account.resetWebAuthorizations');
  await user.gone('[data-testid=privacy-row-web-sessions]');
});
