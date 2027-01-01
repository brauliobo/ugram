import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {setPinned} from '../../telegramApi/world/chatlist';
import {chooseChatMenu, giveViewportHeight, seeChatPinned} from '../chatlist/helpers';
import {openChatMoreMenu} from './setup';

it('shows free-account limit popup, opens Premium promo, dismisses suggestions, and unlocks on live Premium updates (Y06)', async() => {
  giveViewportHeight();
  const server = new TelegramServer();
  const {world} = server;

  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const pinnedPeers = ['Pin1', 'Pin2', 'Pin3', 'Pin4', 'Pin5']
  .map((firstName, i) => world.addUser({firstName, phone: `1555010010${i}`}));
  const extraUser = world.addUser({firstName: 'ExtraChat', phone: '15550100199'});
  const channel = world.addChannel({title: 'BoostTarget', creator: extraUser, members: [alice], username: 'boost_target'});

  world.send(extraUser.id, peerUser(alice), {text: 'Pin me next'});
  world.send(extraUser.id, channel.peer, {text: 'Hello BoostTarget'});
  for(const u of pinnedPeers) {
    world.send(u.id, peerUser(alice), {text: `Msg ${u.firstName}`});
    setPinned(world, alice.id, peerUser(u), true, {notify: false});
  }
  world.promoSuggestions = ['BIRTHDAY_SETUP'];

  const {user} = await boot({server, accounts: [alice]});

  // Dismiss server promo suggestion -> help.dismissSuggestion.
  await user.see('.birthday-suggestion-close');
  await user.click('.birthday-suggestion-close');
  await server.request('help.dismissSuggestion');

  // 1) Pinning a 6th dialog as free user hits PINNED_DIALOGS_TOO_MUCH -> Limit popup with LimitLine + Increase Limit.
  await chooseChatMenu(server, user, 'ExtraChat', 'Pin');
  await user.see('.popup-limit', 'double the limit to 10 chats');
  await user.see('.popup-limit .limit-line-container', '5');
  await user.see('.popup-limit .limit-line-container', '10');
  await seeChatPinned(server, 'ExtraChat', false);

  // Clicking Increase Limit opens PopupPremium (help.getAppConfig + help.getPremiumPromo).
  await user.click('.popup-limit button', 'Increase Limit');
  await user.see('.popup-premium');
  await server.request('help.getPremiumPromo');
  await user.click('.popup-premium .popup-close');
  await user.gone('.popup-premium');

  // 2) Attempting to boost as free user surfaces PREMIUM_ACCOUNT_REQUIRED -> "Premium needed" -> opens PopupPremium.
  await openChatMoreMenu(user, 'BoostTarget', 'Boost Channel');
  await user.see('.popup-boost button', 'Boost Channel');
  await user.click('.popup-boost button', 'Boost Channel');
  await user.see('.popup-confirmation', 'Premium needed');
  await user.click('.popup-confirmation button', 'Yes');
  await user.see('.popup-premium');
  await user.click('.popup-premium .popup-close');
  await user.gone('.popup-premium');
  await user.click('.popup-boost button', 'Cancel');
  await user.gone('.popup-boost');

  // 3) Live updateUser (premium: true) + updateConfig unlocks pinning ExtraChat without a limit popup.
  alice.premium = true;
  world.publish(alice.id, {_: 'updateUser', user_id: alice.id});
  world.publish(alice.id, {_: 'updateConfig'});

  await chooseChatMenu(server, user, 'ExtraChat', 'Pin');
  await seeChatPinned(server, 'ExtraChat', true);
  expect(document.querySelector('.popup-limit')).toBeNull();
});
