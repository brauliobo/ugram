import {choosePhone, loggedOut, PHONE, seeChats, submitPhone, typeCode} from '../accounts/signIn';
import {messages, openChat, send} from '../chat';
import {DataCenter} from '../../telegramApi/mtproto/dataCenter';

it('drops a message altered on the wire, recovers the real one and keeps working', async() => {
  let dc;
  const {server, user, alice, bob} = await loggedOut(undefined, (server) => dc = new DataCenter(server, {
    alter: {text: 'Meet at the station at 9', into: 'Meet at the harbour at 3'}
  }));
  await choosePhone(user);
  await submitPhone(user, PHONE);
  await typeCode(user, '12345');
  await seeChats(user);
  await openChat(user, 'Bob');

  const bobDevice = server.device(bob);
  bobDevice.send(alice, 'Meet at the station at 9');
  bobDevice.send(alice, 'Are you coming?');
  await user.see('.chat.active .bubble .translatable-message', 'Are you coming?');
  await user.see('.chat.active .bubble .translatable-message', 'Meet at the station at 9');
  expect(dc.altered).toBe(true);
  expect(messages()).toEqual(['Hello Alice', 'Meet at the station at 9', 'Are you coming?']);
  expect(document.body.textContent).not.toContain('harbour');

  await send(user, 'On my way');
  await user.see('.bubble.is-out', 'On my way');
  const request = await server.request('messages.sendMessage');
  expect(request.params.message).toBe('On my way');
});
