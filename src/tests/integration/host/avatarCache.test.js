import {TelegramServer} from '../../telegramApi/server';
import {boot} from '../app';
import {peerUser} from '../chat';
import {all, until} from '../user';

it('loads and recovers peer avatars through host.caches', async() => {
  const server = new TelegramServer();
  const alice = server.world.addUser({firstName: 'Alice', phone: '15550100001'});
  const bob = server.world.addUser({
    firstName: 'Bob',
    phone: '15550100002',
    photo: server.world.files.media.photo()
  });
  server.world.send(bob.id, peerUser(alice), {text: 'Hello Alice'});
  const {user} = await boot({server, accounts: [alice]});

  await user.see('.chatlist-chat', 'Bob');
  const findAvatar = () => all('.chatlist-chat', 'Bob')[0]?.querySelector('img[src^="blob:"]');
  const firstImg = await until(server, 'bob avatar loaded', findAvatar);
  const firstSrc = firstImg.getAttribute('src');
  expect(firstSrc).toBeTruthy();

  firstImg.dispatchEvent(new Event('error'));
  const nextImg = await until(server, 'bob avatar reloaded', () => {
    const img = findAvatar();
    const src = img?.getAttribute('src');
    return src && src !== firstSrc ? img : null;
  });
  expect(nextImg.getAttribute('src')).toMatch(/^blob:/);
  expect(nextImg.getAttribute('src')).not.toBe(firstSrc);
});
