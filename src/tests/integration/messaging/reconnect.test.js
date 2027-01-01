import {chatWithBob, messages, openChat, peerUser, send} from '../chat';

it('sends what was written offline once and shows what arrived meanwhile once', async() => {
  const {server, user, alice, bob} = await chatWithBob();
  await openChat(user, 'Bob');

  vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']});
  const doc = server.world.files.document({
    mimeType: 'application/pdf',
    bytes: new Uint8Array([1, 2, 3]),
    attributes: [{_: 'documentAttributeFilename', file_name: 'note.pdf'}]
  });
  server.device(bob).send(alice, 'Read this', {media: {_: 'messageMediaDocument', pFlags: {}, document: doc}});
  await user.see('.bubble.is-in', 'Read this');
  await vi.advanceTimersByTimeAsync(11_000);
  vi.useRealTimers();

  server.disconnect();
  await send(user, 'Written offline');
  await user.see('.bubble.is-out.is-sending', 'Written offline');
  server.device(bob).send(alice, 'Sent while you were away');

  server.reconnect();
  await user.see('.bubble.is-out.is-sent', 'Written offline');
  await user.see('.bubble.is-in', 'Sent while you were away');
  expect(messages().toSorted()).toEqual(['Hello Alice', 'Read this', 'Sent while you were away', 'Written offline']);
  expect(server.world.history(alice.id, peerUser(bob))).toHaveLength(4);
});
