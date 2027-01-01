import {chatWithBob, openChat, peerUser} from '../chat';
import {loginToken} from '../../telegramApi/world/login';

it('requires explicit approval before linking another desktop from a login link', async() => {
  const {server, user, alice} = await chatWithBob((world, alice, bob, server) => {
    const {token} = loginToken(server, server.session('desktop'));
    const url = 'tg://login?token=' + Buffer.from(token).toString('base64url');
    const text = 'Link Desktop';
    world.send(bob.id, peerUser(alice), {text, entities: [{_: 'messageEntityTextUrl', offset: 0, length: text.length, url}]});
  });
  await openChat(user, 'Bob');
  await user.click('.bubble a', 'Link Desktop');
  await user.see('.popup-link-device', 'access to your chats');
  expect(server.requestsOf('auth.acceptLoginToken')).toHaveLength(0);
  await user.click('.popup-link-device .popup-button', 'Link Desktop Device');
  await user.see('.toast', 'Device linked');
  expect(server.session('desktop').scannedBy).toBe(alice.id);
  expect(server.requestsOf('auth.acceptLoginToken')).toHaveLength(1);
});
