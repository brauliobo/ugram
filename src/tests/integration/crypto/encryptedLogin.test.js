import {choosePhone, loggedOut, PHONE, seeChats, submitPhone, typeCode} from '../accounts/signIn';
import {openChat, send} from '../chat';
import {DataCenter} from '../../telegramApi/mtproto/dataCenter';

it('signs in and sends a message over an encrypted WebSocket with compressed replies', async() => {
  const {server, user, alice} = await loggedOut(undefined, (server) => new DataCenter(server));
  await choosePhone(user);
  await submitPhone(user, PHONE);
  await typeCode(user, '12345');
  await seeChats(user);
  await openChat(user, 'Bob');
  await send(user, 'Hello over MTProto');
  await user.see('.bubble.is-out', 'Hello over MTProto');
  const request = await server.request('messages.sendMessage');
  expect(request.userId).toBe(alice.id);
  expect(request.params.message).toBe('Hello over MTProto');
});
