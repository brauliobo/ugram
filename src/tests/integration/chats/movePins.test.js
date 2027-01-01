import {chatWithBob, peerUser} from '../chat';
import {setPinned, reorderPinned} from '../../telegramApi/world/chatlist';
import {chatRow, seeChatOrder, seeChatPinned} from '../chatlist/helpers';

it('moves a pin with the keyboard and accepts a different order from another device', async() => {
  let carol;
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    world.send(alice.id, peerUser(carol), {text: 'Hi'});
    setPinned(world, alice.id, peerUser(carol), true, {notify: false});
    setPinned(world, alice.id, peerUser(bob), true, {notify: false});
  });
  await seeChatPinned(server, 'Bob');
  await seeChatOrder(server, ['Bob', 'Carol']);
  await user.press(`.chatlist-chat[data-peer-id="${bob.id}"] .pin-handle`, 'ArrowDown');
  await seeChatOrder(server, ['Carol', 'Bob']);
  const {params} = await server.request('messages.reorderPinnedDialogs');
  expect(params.order.map(({peer}) => peer.user_id)).toEqual([carol.id, bob.id]);
  expect(params.pFlags.force).toBe(true);
  reorderPinned(server.world, alice.id, 0, [peerUser(bob), peerUser(carol)]);
  await seeChatOrder(server, ['Bob', 'Carol']);
  expect(chatRow('Bob').querySelector('.pin-handle')).toBeTruthy();
});
