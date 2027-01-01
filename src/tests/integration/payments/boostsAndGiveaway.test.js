import {boot} from '../app';
import {openChat} from '../chat';
import {all} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {openChatMoreMenu, submitLocalCardFrame} from './setup';

it('manages channel boosts, launches prepaid and Stars giveaways, views giveaway results and redeems gift codes (Y05)', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);

  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const carol = world.addUser({firstName: 'Carol', phone: '15550100002'});
  const launchpad = world.addChannel({title: 'Launchpad', creator: alice, members: [carol], username: 'launchpad'});
  const fanClub = world.addChannel({title: 'Fan Club', creator: carol, members: [alice], username: 'fanclub'});

  world.send(alice.id, launchpad.peer, {text: 'Welcome to Launchpad'});
  const launchState = pw.channelBoosts(launchpad.peer);
  for(let i = 1; i <= 25; i++) {
    launchState.boosters.push({
      id: `init_boost_${i}`,
      userId: carol.id,
      date: world.now - i * 60,
      expires: world.now + 30 * 86400,
      multiplier: 1
    });
  }
  launchState.boosts = 25;
  launchState.level = 2;
  launchState.currentLevelBoosts = 20;
  launchState.nextLevelBoosts = 30;
  pw.addPrepaidGiveaway(launchpad.peer, {id: '9001', months: 3, quantity: 5, boosts: 20});

  const activeGiveaway = pw.addGiveawayMessage(carol.id, fanClub.peer, {
    channels: [fanClub.id],
    quantity: 3,
    months: 3,
    countries: ['US']
  });
  pw.addGiveawayResultsMessage(carol.id, fanClub, {
    launchMsgId: activeGiveaway.message.id,
    winners: [alice],
    months: 3,
    giftCodeSlug: 'win_slug_1'
  });

  const {user} = await boot({server, accounts: [alice]});

  // 1) Admin Boosts tab on Launchpad: check level, boosters pagination, launch prepaid giveaway, launch Stars giveaway, check Statistics.
  await openChatMoreMenu(user, 'Launchpad', 'Boost Channel');
  await user.see('[data-testid="boosts-tab-content"]', '25');
  await user.see('[data-testid="boosts-prepaid-giveaway"]');
  expect(all('[data-testid="boosts-tab-content"] .boosts-user-row')).toHaveLength(20);

  await user.click('[data-testid="boosts-show-more"]');
  await user.gone('[data-testid="boosts-show-more"]');
  expect(all('[data-testid="boosts-tab-content"] .boosts-user-row')).toHaveLength(25);
  expect(server.requestsOf('premium.getBoostsList').map((req) => req.params.offset)).toEqual(['', '20']);

  await user.click('.boosts-user-row', 'Carol');
  const lookup = await server.request('premium.getUserBoosts');
  expect(lookup.params.peer.channel_id).toBe(launchpad.id);
  expect(lookup.params.user_id.user_id).toBe(carol.id);
  await user.see('.boosts-user-details', 'Carol');
  expect(all('.boosts-user-details > div')).toHaveLength(25);
  await user.click('.popup-confirmation .popup-button', 'OK');
  await user.gone('.boosts-user-details');

  // Launch prepaid giveaway.
  await user.click('[data-testid="boosts-prepaid-giveaway"]');
  await user.see('[data-testid="boosts-via-gifts-popup-content"]');
  expect(all('[data-testid="boosts-via-gifts-popup-content"]')[0].textContent).not.toContain('[object ');
  await user.click('[data-testid="boosts-via-gifts-submit"]');
  await user.click('.popup-confirmation button', 'Start');
  await user.gone('[data-testid="boosts-via-gifts-popup-content"]');
  expect(server.requestsOf('payments.launchPrepaidGiveaway')).toHaveLength(1);
  await user.gone('[data-testid="boosts-prepaid-giveaway"]');
  await user.see('.chat.active .bubble-giveaway');

  // Launch Stars giveaway with additional prize + country selection via checkout card form.
  await user.click('[data-testid="boosts-via-gifts-button"]');
  await user.see('[data-testid="boosts-via-gifts-popup-content"]');
  await user.click('[data-testid="boosts-via-gifts-popup-content"] .popup-boosts-mode-button', 'Telegram Stars');
  await user.see('[data-testid="boosts-via-gifts-popup-content"] .popup-boosts-range');
  await user.see('[data-testid="boosts-via-gifts-popup-content"]', '1000');
  expect(server.requestsOf('payments.getStarsGiveawayOptions').length).toBeGreaterThan(0);
  expect(server.requestsOf('payments.getPremiumGiftCodeOptions').length).toBeGreaterThan(0);

  await user.click('[data-testid="boosts-via-gifts-popup-content"] .popup-boosts-choice', 'Additional Prizes');
  await user.type('[data-testid="boosts-via-gifts-popup-content"] input[placeholder*="Prize"], [data-testid="boosts-via-gifts-popup-content"] input[maxlength="128"]', 'VIP Merch');
  await user.click('[data-testid="boosts-via-gifts-popup-content"] button', 'from all countries');
  await user.see('[data-testid="pick-country-popup"]');
  await user.click('[data-testid="pick-country-popup"] [role="option"] > *', 'United States');
  await user.click('[data-testid="pick-country-save"]');
  await user.gone('[data-testid="pick-country-popup"]');
  await user.see('[data-testid="boosts-via-gifts-popup-content"] button', '1 country');

  await user.click('[data-testid="boosts-via-gifts-submit"]');
  await user.see('[data-testid="payment-checkout-popup-content"]');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Payment method');
  await submitLocalCardFrame(user);
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.gone('[data-testid="boosts-via-gifts-popup-content"]');
  await user.see('.chat.active .bubble-giveaway', '1000');
  await user.see('.chat.active .bubble-giveaway', 'VIP Merch');
  await user.see('.chat.active .bubble-giveaway-country', 'United States');

  // Open channel Statistics -> stats.getBroadcastStats.
  await openChatMoreMenu(user, 'Launchpad', 'Statistics');
  await server.request('stats.getBroadcastStats');

  // 2) Member view on Fan Club: inspect active giveaway & winning results -> check/apply gift code -> boost channel + errors.
  await openChat(user, 'Fan Club');
  await user.see('.bubble-giveaway:not(.bubble-giveaway-results)', 'United States');
  await user.click('.chat.active .bubble.is-giveaway:not(:has(.bubble-giveaway-results)) .bubble-view-button');
  await user.see('.popup-confirmation');
  expect(server.requestsOf('payments.getGiveawayInfo').length).toBe(1);
  await user.click('.popup-confirmation button', 'OK');
  await user.gone('.popup-confirmation');

  // Free user trying to boost triggers PREMIUM_ACCOUNT_REQUIRED -> "Premium needed".
  await openChatMoreMenu(user, 'Fan Club', 'Boost Channel');
  await user.see('.popup-boost button', 'Boost Channel');
  await user.click('.popup-boost button', 'Boost Channel');
  await user.see('.popup-confirmation', 'Premium needed');
  await user.click('.popup-confirmation button', 'Cancel');
  await user.gone('.popup-confirmation');
  await user.click('.popup-boost button', 'Cancel');
  await user.gone('.popup-boost');

  // Click winning giveaway results bubble -> View my prize -> GiftLinkPopup -> Use Link activates Premium!
  await user.click('.chat.active .bubble.is-giveaway:has(.bubble-giveaway-results) .bubble-view-button');
  await user.see('.popup-confirmation button', 'View my prize');
  await user.click('.popup-confirmation button', 'View my prize');
  await user.see('[data-testid="gift-link-popup"] button:not([disabled])', 'Use Link');
  expect(all('[data-testid="gift-link-popup"]')[0].textContent).not.toContain('[object ');
  await user.click('[data-testid="gift-link-popup"] button:not([disabled])', 'Use Link');
  await user.gone('[data-testid="gift-link-popup"]');
  expect(server.requestsOf('payments.checkGiftCode')).toHaveLength(1);
  expect(server.requestsOf('payments.applyGiftCode')).toHaveLength(1);
  expect(world.users.get(alice.id).premium).toBe(true);

  // Boost Fan Club cleanly via premium.applyBoost, then verify BOOST_NOT_MODIFIED and PREMIUM_GIFTED_USERS errors.
  await openChatMoreMenu(user, 'Fan Club', 'Boost Channel');
  await user.see('.popup-boost button', 'Boost Channel');
  await user.click('.popup-boost button', 'Boost Channel');
  await server.request('premium.applyBoost');
  await user.see('.popup-boost', 'You boosted');
  expect(pw.channelBoosts(fanClub.peer).boosts).toBe(1);

  server.failNext('premium.applyBoost', 'BOOST_NOT_MODIFIED');
  await user.click('.popup-boost button', 'Boost Channel');
  await user.see('.popup-confirmation', 'Already Boosted');
  await user.click('.popup-confirmation button', 'OK');
  await user.gone('.popup-confirmation');

  server.failNext('premium.applyBoost', 'PREMIUM_GIFTED_USERS');
  await user.click('.popup-boost button', 'Boost Channel');
  await user.see('.popup-confirmation', 'gifted Premium');
  await user.click('.popup-confirmation button', 'OK');
  await user.gone('.popup-confirmation');
});
