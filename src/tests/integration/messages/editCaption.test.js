import {chatWithBob, chooseInMessageMenu, openChat, peerUser, send} from '../chat';

it('checks caption access before editing a sent photo and keeps the draft when access expires', async() => {
  let photo;
  const {server, user} = await chatWithBob((world, alice, bob) => {
    photo = world.files.media.sendPhoto(alice.id, peerUser(bob), {caption: 'Sunrise'}).message;
  });
  await openChat(user, 'Bob');
  await chooseInMessageMenu(user, 'Sunrise', 'Edit');
  await user.see('.input-message-input[data-peer-id]', 'Sunrise');
  expect((await server.request('messages.getMessageEditData')).params.id).toBe(photo.id);
  await send(user, 'Sunset');
  await user.see('.bubble.is-out', 'Sunset');
  await user.type('.input-message-input[data-peer-id]', 'A draft');
  server.failNext('messages.getMessageEditData', 'MESSAGE_ID_INVALID');
  await chooseInMessageMenu(user, 'Sunset', 'Edit');
  await user.see('.toast', 'This message can no longer be edited');
  await user.see('.input-message-input[data-peer-id]', 'A draft');
});
