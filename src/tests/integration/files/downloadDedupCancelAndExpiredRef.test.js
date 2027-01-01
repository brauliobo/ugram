import {TelegramServer} from '../../telegramApi/server';
import {boot} from '../app';
import {openChat, peerUser} from '../chat';
import {all, until} from '../user';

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
  server.world.files.media.sendDocument(bob.id, peerUser(alice), sent.message.media.document);
  const docId = String(sent.message.media.document.id);
  const forDoc = ({location}) => String(location?.id) === docId;

  const hold = server.hold('upload.getFile', forDoc);
  const {user} = await boot({server, accounts: [alice]});
  await openChat(user, 'Bob');
  await user.see('.bubble .document', 'notes.txt');
  await until(server, 'both copies downloading', () => all('.bubble .document.downloading').length === 2);

  const docGets = () => server.requestsOf('upload.getFile').filter((r) => forDoc(r.params));
  await server.request('upload.getFile', forDoc);
  expect(docGets()).toHaveLength(1);

  await user.click('.bubble .document .preloader-container');
  await user.gone('.bubble .document.downloading');
  hold.release();
  expect(docGets()).toHaveLength(1);

  server.world.files.media.expire(docId);
  await user.click('.bubble .document .preloader-container.manual');

  await user.see('.bubble .document.downloaded');
  expect(docGets()).toHaveLength(3);
  expect(server.requestsOf('messages.getMessages').length).toBeGreaterThanOrEqual(1);
});
