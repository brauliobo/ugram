import {TelegramServer} from '../../telegramApi/server';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';

it('deduplicates concurrent document downloads, cancels in flight, and retries after expired file_reference', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  const sent = server.world.files.media.sendDocument(bob.id, peerUser(alice), {
    caption: 'Attached notes',
    fileName: 'notes.txt',
    mimeType: 'text/plain',
    text: 'Document payload body'
  });
  const docId = String(sent.message.media.document.id);
  const forDoc = ({location}) => String(location?.id) === docId;

  const hold = server.hold('upload.getFile', forDoc);
  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Bob');
  await user.see('.bubble .document', 'notes.txt');
  await user.see('.bubble .document .preloader-container');

  // 1. Auto-download + duplicate click while held -> deduplicated to a single upload.getFile request for this doc
  const docGets = () => server.requestsOf('upload.getFile').filter((r) => forDoc(r.params));
  await server.request('upload.getFile', (p) => forDoc(p));
  await user.click('.bubble .document .document-ico');
  expect(docGets()).toHaveLength(1);

  // 2. Cancel in flight
  await user.click('.bubble .document .preloader-container');
  await user.gone('.bubble .document.downloading');
  hold.release();
  expect(docGets()).toHaveLength(1);

  // 3. Expire file_reference and retry -> refreshes via messages.getMessages and downloads cleanly
  server.world.files.media.expire(docId);
  const secondGet = server.request('upload.getFile', (p) => forDoc(p) && docGets().length >= 2);
  await user.see('.bubble .document .preloader-container.manual');
  await user.click('.bubble .document .preloader-container.manual');

  await secondGet;
  await user.gone('.bubble .document.downloading');
  await expect.poll(() => server.requestsOf('messages.getMessages').length).toBeGreaterThanOrEqual(1);
});
