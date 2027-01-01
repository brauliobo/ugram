import {boot} from '../app';
import {all, texts} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {openChannelEdit} from './setup';

it('loads channel Stars revenue stats, pages transactions, and connects and revokes affiliate bots', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  world.appConfig = {starref_connect_allowed: true};
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const helperBot = world.addUser({firstName: 'HelperBot', username: 'helper_bot', bot: true});
  const partnerBot = world.addUser({firstName: 'PartnerBot', username: 'partner_bot', bot: true});

  const channel = world.addChannel({title: 'Creators', creator: alice, username: 'creators'});
  world.send(alice.id, channel.peer, {text: 'Welcome to Creators'});
  pw.setRevenue(channel.peer, {currentBalance: 400, availableBalance: 250, overallRevenue: 900, withdrawalEnabled: true});
  pw.setRevenue(channel.peer, {ton: true, currentBalance: 3000000000n, availableBalance: 1500000000n, overallRevenue: 5000000000n, withdrawalEnabled: true});
  const helperEntry = pw.addConnectedAffiliate(channel.peer, helperBot, {revenue: 120});
  pw.addSuggestedAffiliate(channel.peer, partnerBot, {commissionPermille: 200});
  for(let i = 1; i <= 32; i++) {
    pw.creditStars(channel.peer, 10, {title: `Channel Income ${String(i).padStart(2, '0')}`, notify: false});
  }
  pw.creditStars(alice.id, 99, {title: 'Alice Personal Income', notify: false});

  const openedUrls = [];
  let waitUrl;
  const openSpy = vi.spyOn(window, 'open').mockImplementation((url) => {
    openedUrls.push(url);
    waitUrl?.(url);
    waitUrl = undefined;
    return null;
  });
  const nextOpenedUrl = (expected) => openedUrls.includes(expected) ?
    Promise.resolve(expected) :
    new Promise((resolve) => { waitUrl = resolve; });
  const {user} = await boot({server, accounts: [alice]});

  await openChannelEdit(user, 'Creators');
  await user.click('[data-testid="edit-peer-affiliates"]');
  await user.see('[data-testid="stars-revenue-popup"]');

  const statsReq = await server.request('payments.getStarsRevenueStats');
  expect(statsReq.params.peer).toMatchObject({_: 'inputPeerChannel', channel_id: channel.id});
  expect(!!statsReq.params.pFlags?.ton).toBe(false);

  // Affiliates tab: connect suggested bot and revoke existing link.
  await user.see('[data-testid="stars-revenue-popup"] [role="tab"][aria-selected="true"]', 'Affiliates');
  await user.see('[data-testid="stars-revenue-popup"] .stars-revenue-row', 'HelperBot');
  await user.see('[data-testid="stars-revenue-popup"] .stars-revenue-row', 'PartnerBot');
  await user.click('.stars-revenue-row button', 'HelperBot');
  await user.see('.stars-revenue-link', helperEntry.url);
  const lookup = await server.request('payments.getConnectedStarRefBot');
  expect(lookup.params.bot.user_id).toBe(helperBot.id);
  expect(lookup.params.peer.channel_id).toBe(channel.id);
  await user.click('[data-testid="stars-revenue-popup"] button', 'Add');
  await user.see('[data-testid="stars-revenue-popup"] section:first-of-type .stars-revenue-row', 'PartnerBot');

  await user.click('[data-testid="stars-revenue-popup"] button[aria-label="Revoke affiliate"]');
  await user.gone('[data-testid="stars-revenue-popup"] .stars-revenue-row', 'HelperBot');
  const revokeReq = server.requestsOf('payments.editConnectedStarRefBot')[0];
  expect(revokeReq.params.peer).toMatchObject({_: 'inputPeerChannel', channel_id: channel.id});
  expect(revokeReq.params.link).toBe(helperEntry.url);
  expect(revokeReq.params.pFlags?.revoked).toBe(true);

  // Overview tab: stats match server ledger, Ads & Withdraw URLs, TON toggle.
  await user.click('[data-testid="stars-revenue-popup"] [role="tab"]', 'Overview');
  await user.see('[data-testid="stars-revenue-popup"] .stars-revenue-cards', '400');
  expect(texts('[data-testid="stars-revenue-popup"] .stars-revenue-cards dd')).toEqual(['400', '250', '900']);

  const adsUrl = nextOpenedUrl('https://ads.telegram.org/account/test');
  await user.click('[data-testid="stars-revenue-ads"]');
  await server.request('payments.getStarsRevenueAdsAccountUrl');
  expect(await adsUrl).toBe('https://ads.telegram.org/account/test');

  await user.type('[data-testid="stars-revenue-popup"] input[inputmode="numeric"]', '50');
  const withdrawUrl = nextOpenedUrl('https://fragment.com/withdraw/test');
  await user.click('[data-testid="stars-revenue-withdraw"]');
  const withdrawReq = await server.request('payments.getStarsRevenueWithdrawalUrl');
  expect(withdrawReq.params.amount).toBe(50);
  expect(await withdrawUrl).toBe('https://fragment.com/withdraw/test');

  // Transactions tab with paging for the channel's own ledger (not Alice's).
  await user.click('[data-testid="stars-revenue-popup"] [role="tab"]', 'All Transactions');
  await user.see('[data-testid="stars-revenue-popup"] .stars-revenue-row', 'Channel Income 32');
  await user.gone('[data-testid="stars-revenue-popup"] .stars-revenue-row', 'Alice Personal Income');
  expect(all('[data-testid="stars-revenue-popup"] .stars-revenue-row')).toHaveLength(30);
  await user.click('[data-testid="stars-revenue-popup"] button', 'More');
  await user.gone('[data-testid="stars-revenue-popup"] button', 'More');
  await user.see('[data-testid="stars-revenue-popup"] .stars-revenue-row', 'Channel Income 01');
  expect(all('[data-testid="stars-revenue-popup"] .stars-revenue-row')).toHaveLength(32);
  for(const req of server.requestsOf('payments.getStarsTransactions')) {
    expect(req.params.peer).toMatchObject({_: 'inputPeerChannel', channel_id: channel.id});
  }

  // Currency toggle switches to TON revenue stats.
  await user.click('[data-testid="stars-revenue-currency"]');
  await user.click('[data-testid="stars-revenue-popup"] [role="tab"]', 'Overview');
  await user.see('[data-testid="stars-revenue-popup"] .stars-revenue-cards', '1.5');
  expect(texts('[data-testid="stars-revenue-popup"] .stars-revenue-cards dd')).toEqual(['3', '1.5', '5']);

  openSpy.mockRestore();
});
