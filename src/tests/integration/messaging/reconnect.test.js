import {chatWithBob, messages, openChat, peerUser, send} from '../chat';

it('sends what was written offline once and shows what arrived meanwhile once', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  const doc = server.world.files.document({
    mimeType: 'application/pdf',
    bytes: new Uint8Array([1, 2, 3]),
    attributes: [{_: 'documentAttributeFilename', file_name: 'note.pdf'}]
  });
  server.device(bob).send(alice, 'Read this', {media: {_: 'messageMediaDocument', pFlags: {}, document: doc}});
  await user.see('.bubble.is-in', 'Read this');
  const download = await server.request('upload.getFile', ({location}) => location.id === doc.id);
  await download.connection.closed;

  const emoji = server.hold('messages.getEmojiStickers');
  await user.type('.input-message-input[data-peer-id]', 'Written');
  await emoji.next();

  server.disconnect();
  await send(user, 'Written offline');
  await user.see('.bubble.is-out.is-sending', 'Written offline');
  server.device(bob).send(alice, 'Sent while you were away');

  const delivery = server.hold('messages.sendMessage');
  server.reconnect();
  emoji.release();
  await delivery.next();
  await user.see('.bubble.is-in', 'Sent while you were away');
  delivery.release();
  await user.see('.bubbles-group-last .bubble.is-out.is-sent', 'Written offline');
  expect(messages()).toEqual(['Hello Alice', 'Read this', 'Sent while you were away', 'Written offline']);
  expect(server.world.history(alice.id, peerUser(bob))).toHaveLength(4);
});
