import {TelegramServer} from '../telegramApi/server';
import {boot} from './app';
import {peerUser} from './chat';

it('shows an avatar stripped preview before its full photo finishes loading', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({firstName: 'Bob', phone: '15550100002'});
  server.world.files.media.setUserPhoto(bob, {width: 160, height: 160});
  server.world.send(bob.id, peerUser(alice), {text: 'Hi Alice'});

  const hold = server.hold('upload.getFile', ({location}) => location?._ === 'inputPeerPhotoFileLocation');
  const {user} = await boot({server, accounts: [alice]});

  await user.see('.chatlist-chat', 'Bob');
  await user.see('.chatlist-chat img.avatar-photo-thumbnail');
  expect(document.querySelector('.chatlist-chat img.avatar-photo:not(.avatar-photo-thumbnail)')).toBeNull();

  hold.release();
  await user.see('.chatlist-chat img.avatar-photo:not(.avatar-photo-thumbnail)');
  await user.gone('.chatlist-chat img.avatar-photo-thumbnail');
});
