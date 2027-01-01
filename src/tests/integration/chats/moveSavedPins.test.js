import {chatWithBob, peerUser} from '../chat';
import {saveMessage, reorderSavedDialogPins} from '../../telegramApi/world/saved';
import {chooseChatMenu, seeChatOrder, seeChatPinned} from '../chatlist/helpers';

it('moves a pinned Saved Messages chat and accepts a later server order', async() => {
  let carol;
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    carol = world.addUser({firstName: 'Carol', phone: '15550100003'});
    saveMessage(world, alice.id, {savedPeer: peerUser(carol), text: 'Notes'});
    saveMessage(world, alice.id, {savedPeer: peerUser(bob), text: 'Plans'});
    reorderSavedDialogPins(world, alice.id, [peerUser(bob), peerUser(carol)], {notify: false});
  });
  await chooseChatMenu(server, user, 'Saved Messages', 'View as Chats');
  const list = '.shared-media-container';
  await seeChatPinned(server, 'Bob', true, list);
  await seeChatOrder(server, ['Bob', 'Carol'], list);
  await user.press(`${list} [data-thread-id="${bob.id}"] .pin-handle`, 'ArrowDown');
  await seeChatOrder(server, ['Carol', 'Bob'], list);
  const {params} = await server.request('messages.reorderPinnedSavedDialogs');
  expect(params.order.map(({peer}) => peer.user_id)).toEqual([carol.id, bob.id]);
  reorderSavedDialogPins(server.world, alice.id, [peerUser(bob), peerUser(carol)]);
  await seeChatOrder(server, ['Bob', 'Carol'], list);
});
