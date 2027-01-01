import './browser';
import {chatWithBob, openChat, peerUser} from '../chat';
import {texts} from '../user';
import {CallPeer} from '../../telegramApi/world/callPeer';

export const CALL = '[data-testid="private-call-popup"]';

/** Alice sees her chat list; Bob's phone is ready to call her or to be called. */
export async function withBob(history) {
  const app = await chatWithBob(history);
  await app.user.see('.chatlist-chat', 'Bob');
  return {...app, bobPhone: new CallPeer(app.server, app.bob)};
}

/** As `withBob`, with an earlier call from Bob in the open chat, which Alice can click to call back. */
export async function chatWithPastCall(prepare) {
  const app = await withBob((world, alice, bob) => {
    prepare?.(bob);
    const action = {_: 'messageActionPhoneCall', pFlags: {}, call_id: '1', reason: {_: 'phoneCallDiscardReasonHangup'}, duration: 65};
    world.send(bob.id, peerUser(alice), {action});
  });
  await openChat(app.user, 'Bob');
  return app;
}

/** The button of the call window under `label`. */
export async function press(user, label) {
  const button = await user.see(`${CALL} .call-button-container`, label);
  button.querySelector('button').click();
}

export async function seeSameEmoji(user, bobPhone) {
  await user.see(`${CALL} .call-emojis span`);
  expect(texts(`${CALL} .call-emojis span`)).toEqual(bobPhone.emojis());
}
