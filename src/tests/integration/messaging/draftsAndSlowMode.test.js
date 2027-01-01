import {chatWithBob, openChat, peerUser, send} from '../chat';
import {editDefaultBannedRights, rights, toggleSlowMode} from '../../telegramApi/world/groups';

it('syncs drafts across devices, respects text restrictions and queues slow-mode sends in order', async() => {
  let room;
  const {server, user, alice, bob} = await chatWithBob((world, alice, bob) => {
    room = world.addSupergroup({title: 'Reading club', creator: bob, members: [alice]});
    toggleSlowMode(world, room, 2);
    world.send(bob.id, room.peer, {text: 'Welcome readers'});
  });
  const input = '.chat.active .input-message-input[data-peer-id]';
  await openChat(user, 'Bob');
  await user.type(input, 'Started here');
  await openChat(user, 'Reading club');
  await server.request('messages.saveDraft', ({message}) => message === 'Started here');
  await user.see('.chatlist-chat .dialog-subtitle', 'Started here');

  server.world.saveDraft(alice.id, peerUser(bob), {message: 'Edited on my phone'});
  await user.see('.chatlist-chat .dialog-subtitle', 'Edited on my phone');
  await openChat(user, 'Bob');
  await user.see(input, 'Edited on my phone');
  await user.click('.chat.active .btn-send');
  await user.see('.bubble.is-out.is-sent', 'Edited on my phone');
  expect(server.world.dialogState(alice.id, peerUser(bob)).draft).toBeUndefined();

  const restrict = (flags) => editDefaultBannedRights(server.world, room, rights('chatBannedRights', flags, {until_date: 0}));
  restrict(['send_plain']);
  await openChat(user, 'Reading club');
  await user.see(input + '[contenteditable="false"]');
  await user.see('.chat.active .input-field-placeholder', 'Text is not Allowed');
  restrict([]);
  await user.see(input + '[contenteditable="true"]');
  await user.see('.chat.active .input-field-placeholder', 'Message');

  server.failNext('messages.sendMessage', 'SLOWMODE_WAIT_1');
  await send(user, 'First review');
  await user.see('.bubble.is-slowmode-queued', 'First review');
  await send(user, 'Second review');
  await user.see('.bubble.is-slowmode-queued', 'Second review');
  await user.see('.time-slowmode-queue[aria-label*="Sending in"]');
  await user.see('.bubble.is-out.is-sent', 'First review');
  await user.see('.bubble.is-out.is-sent', 'Second review');
  await user.gone('.bubble.is-slowmode-queued');
  expect(server.world.history(alice.id, room.peer).filter(({fromId}) => fromId === alice.id).map(({message}) => message))
  .toEqual(['Second review', 'First review']);
});
