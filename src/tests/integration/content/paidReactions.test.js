import {boot} from '../app';
import {openChat} from '../chat';
import {all, until} from '../user';
import {TelegramServer} from '../../telegramApi/server';
import {
  emojiReaction,
  enableReactions,
  reactToMessage,
  setChatReactions,
  setStarsBalance,
  starsBalance
} from '../../telegramApi/world/contentReactions';

it('M19a: previews paid reactions in this tab only, refunds on undo without leaving 0, commits final amount, and toggles privacy', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  setStarsBalance(server.world, alice.id, 4);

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

  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'PaidNews');

  // Connect a second tab port to the shared worker to verify unsent previews never cross tabs.
  const tab2 = new SharedWorker('/index.worker.js');
  const tab2ReactionEvents = [];
  let onTab2Reaction;
  tab2.port.onmessage = ({data}) => {
    const tasks = data?.type === 'batch' ? data.payload : [data];
    for(const task of tasks) {
      const event = task?.type === 'invoke' && task.payload?.type === 'event' ? task.payload.payload : undefined;
      if(event?.name === 'messages_reactions') {
        const hasPaid = event.args?.[0]?.some((item) => item.message?.reactions?.results?.some((r) => r.reaction?._ === 'reactionPaid'));
        if(hasPaid) {
          tab2ReactionEvents.push(event.args);
          onTab2Reaction?.(event.args);
        }
      }
    }
  };
  tab2.port.start();

  const postBubble = () => all('.bubble').find((el) => el.textContent.includes('Support post'));
  const paidPill = () => postBubble()?.querySelector('reaction-element.is-paid');

  // Empty paid star pill appears without any "0" counter.
  await until(server, 'empty paid reaction button', paidPill);
  expect(paidPill().querySelector('.reaction-counter')).toBeNull();
  expect(paidPill().textContent).not.toContain('0');

  // 1. Stage +2 paid reaction -> triggers lazy getStarsStatus + preview + countdown toast; no server call, no cross-tab event.
  paidPill().click();
  paidPill().click();
  await server.request('payments.getStarsStatus');
  await user.see('.paid-reaction-tooltip .tooltip-undo');
  await user.see('.paid-reaction-tooltip', '2');
  await until(server, 'staged +2 counter on paid pill', () => {
    const counter = paidPill()?.querySelector('.reaction-paid-counter .animated-counter-decimal-placeholder');
    return paidPill()?.classList.contains('effect-active') && counter?.innerText === '2' ? counter : undefined;
  });
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(0);
  expect(tab2ReactionEvents).toHaveLength(0);

  // Undo cancels without sending anything, leaves no "0" button, and refunds reserved stars.
  await user.click('.paid-reaction-tooltip .tooltip-undo');
  await user.gone('.paid-reaction-tooltip');
  await until(server, 'paid preview cleared after undo', () => !paidPill()?.classList.contains('effect-active'));
  expect(paidPill().querySelector('.reaction-counter')).toBeNull();
  expect(paidPill().textContent).not.toContain('0');
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(0);
  expect(tab2ReactionEvents).toHaveLength(0);

  // 2. Stage +3 paid reaction (only possible if the 2 reserved stars were refunded: 4 >= 3)
  // and let the 5s timer commit only the final 3 stars.
  const tab2Committed = new Promise((resolve) => {
    onTab2Reaction = resolve;
  });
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
  await tab2Committed;
  expect(starsBalance(server.world, alice.id)).toBe(1);

  // 3. Open StarReactionPopup: remaining balance is 1 (reserved stars cleared), toggle privacy.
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

  // 4. Attempting to spend 2 stars (> 1 remaining) opens the Stars top-up popup without sending.
  const totalRequestsBefore = server.requestsOf('messages.sendPaidReaction').length;
  paidPill().click();
  paidPill().click();
  await user.see('[data-testid="stars-popup"]');
  expect(server.requestsOf('messages.sendPaidReaction')).toHaveLength(totalRequestsBefore);
});
