import {chatWithBob, openChat, peerUser, send} from '../chat';
import {sendCode} from '../../telegramApi/world/login';

it('invalidates only the login code when sending a message containing several numbers', async() => {
  const {server, user, alice} = await chatWithBob((world, alice, bob, server) => {
    world.nextUserId = 777000;
    const service = world.addUser({firstName: 'Notifications', verified: true});
    sendCode(server, alice.phone, {_: 'auth.sentCodeTypeApp', length: 5});
    world.send(service.id, peerUser(alice), {text: 'Login code 12345'});
  });
  await openChat(user, 'Bob');
  await send(user, '67890 and 1-23-45');
  await user.see('.bubble.is-out', '67890 and 1-23-45');
  expect((await server.request('account.invalidateSignInCodes')).params.codes).toEqual(['12345']);
  expect(server.loginCode(alice.phone)).toBeUndefined();
});
