import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {
  emojiReaction,
  enableReactions,
  reactToMessage,
  setChatReactions,
  starsBalance
} from '../../telegramApi/world/reactions';

it('M19a: waits for initial balance, previews/undoes/commits paid reactions, refunds/clears on BALANCE_TOO_LOW, and toggles privacy', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});

  enableReactions(server.world, {
    reactions: [{emoticon: '🔥', title: 'Fire'}],
    top: ['🔥'],
    defaultReaction: '🔥'
  });

  const channel = server.world.addChannel({title: 'PaidNews', creator: bob, members: [alice]});
  setChatReactions(channel, {
    availableReactions: {_: 'chatReactionsAll', pFlags: {}},
    paidReactionsAvailable: true
  });
  const post = server.world.send(bob.id, channel.peer, {text: 'Support post'}).message;
  reactToMessage(server.world, bob.id, channel.peer, post.id, [emojiReaction('🔥')]);

  const holdStars = server.hold('payments.getStarsStatus');
  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'PaidNews');

  const postBubble = () => all('.bubble').find((el) => el.textContent.includes('Support post'));
  const paidPill = () => postBubble()?.querySelector('reaction-element.is-paid');

  // Empty paid star pill appears without any "0" counter.
  await until(server, 'empty paid reaction button', paidPill);
  expect(paidPill().querySelector('.reaction-counter')).toBeNull();
  expect(paidPill().textContent).not.toContain('0');

  // 1. Clicking before payments.getStarsStatus returns waits for real balance (0) instead of NaN < count === false.
  paidPill().click();
  await holdStars.next();
  expect(document.querySelector('.paid-reaction-tooltip')).toBeNull();
  expect(document.querySelector('[data-testid="stars-popup"]')).toBeNull();
  expect(paidPill().classList.contains('effect-active')).toBe(false);
  holdStars.release();

  await user.see('[data-testid="stars-popup"]');
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(0);
  await user.click('[data-testid="stars-popup"] button[aria-label="Close"]');
  await user.gone('[data-testid="stars-popup"]');

  // Credit 4 stars (wait until the UI balance shows 4 in StarReactionPopup).
  paymentsWorld(server.world).creditStars(alice.id, 4);
  await user.contextMenu('.bubble .translatable-message', 'Support post');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  all('#bubble-contextmenu.active .btn-menu-reactions-reaction')[0].click();
  await user.see('[data-testid="star-reaction-popup"] .stars-balance-subtitle', '4');
  await user.click('[data-testid="star-reaction-popup"] .popup-close');
  await user.gone('[data-testid="star-reaction-popup-content"]');

  // 2. Stage +2 paid reaction -> preview + countdown toast; undo sends nothing and leaves no "0".
  paidPill().click();
  paidPill().click();
  await user.see('.paid-reaction-tooltip .tooltip-undo');
  await user.see('.paid-reaction-tooltip', '2');
  await until(server, 'staged +2 counter on paid pill', () => {
    const counter = paidPill()?.querySelector('.reaction-paid-counter .animated-counter-decimal-placeholder');
    return paidPill()?.classList.contains('effect-active') && counter?.innerText === '2' ? counter : undefined;
  });
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(0);

  await user.click('.paid-reaction-tooltip .tooltip-undo');
  await user.gone('.paid-reaction-tooltip');
  await until(server, 'paid preview cleared after undo', () => !paidPill()?.classList.contains('effect-active'));
  expect(paidPill().querySelector('.reaction-counter')).toBeNull();
  expect(paidPill().textContent).not.toContain('0');
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(0);

  // 3. Stage +3 paid reaction (requires refunded stars: 4 >= 3) and commit final amount (balance -> 1).
  paidPill().click();
  paidPill().click();
  paidPill().click();
  await user.see('.paid-reaction-tooltip .tooltip-undo');
  const sendPaidReq = await server.request('messages.sendPaidReaction');
  expect(sendPaidReq.params.count).toBe(3);
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(1);
  await until(server, 'committed paid reaction 3 shown', () => {
    return paidPill()?.classList.contains('is-chosen') && paidPill().textContent.includes('3');
  });
  expect(starsBalance(server.world, alice.id)).toBe(1);

  // 4. Server refuses next +1 commit with BALANCE_TOO_LOW -> refunds reserved star, clears preview, no unhandled rejection.
  const sentBeforeFail = server.requestsOf('messages.sendPaidReaction').length;
  server.failNext('messages.sendPaidReaction', 'BALANCE_TOO_LOW');
  paidPill().click();
  await user.see('.paid-reaction-tooltip .tooltip-undo');
  await until(server, 'failed sendPaidReaction BALANCE_TOO_LOW', () => {
    const req = server.requestsOf('messages.sendPaidReaction')[sentBeforeFail];
    return req?.error?.type === 'BALANCE_TOO_LOW' ? req : undefined;
  });
  await until(server, 'failed paid preview cleared back to committed 3', () => {
    return !paidPill()?.classList.contains('effect-active') && paidPill()?.textContent.includes('3') && !paidPill()?.textContent.includes('4');
  });
  await user.see('.toast.is-visible', 'An error occurred. Please try again later.');
  document.body.dispatchEvent(new MouseEvent('click', {bubbles: true, cancelable: true}));
  await user.gone('.toast.is-visible');
  expect(starsBalance(server.world, alice.id)).toBe(1);

  // 5. Open StarReactionPopup -> verify remaining balance is 1 (reserved star refunded) and toggle privacy.
  await user.contextMenu('.bubble .translatable-message', 'Support post');
  await user.see('#bubble-contextmenu.active .btn-menu-reactions-container.is-visible');
  all('#bubble-contextmenu.active .btn-menu-reactions-reaction')[0].click();
  await user.see('[data-testid="star-reaction-popup"] .stars-balance-subtitle', '1');
  await server.request('messages.getPaidReactionPrivacy');
  (await user.see('[data-testid="star-reaction-show-top"]')).click();
  const privacyReq = await server.request('messages.togglePaidReactionPrivacy');
  expect(privacyReq.params.private._).toBe('paidReactionPrivacyAnonymous');
  await user.click('[data-testid="star-reaction-popup"] .popup-close');
  await user.gone('[data-testid="star-reaction-popup-content"]');

  // 6. Attempting to spend 2 stars (> 1 remaining) opens Stars top-up popup without sending.
  const totalRequestsBefore = server.requestsOf('messages.sendPaidReaction').length;
  paidPill().click();
  paidPill().click();
  await user.see('[data-testid="stars-popup"]');
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(totalRequestsBefore);
});
