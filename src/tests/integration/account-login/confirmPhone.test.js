import {chatWithBob, openChat, peerUser} from '../chat';

it('confirms the account phone from a cancellation link', async() => {
  const {server, user} = await chatWithBob((world, alice, bob) => {
    alice.confirmationHash = 'example';
    const text = 'Confirm number';
    const url = 'tg://confirmphone?phone=' + alice.phone + '&hash=example';
    world.send(bob.id, peerUser(alice), {text, entities: [{_: 'messageEntityTextUrl', offset: 0, length: text.length, url}]});
  });
  await openChat(user, 'Bob');
  await user.click('.bubble a', 'Confirm number');
  await user.see('.popup-phone-code', 'call');
  await user.type('.popup-phone-code input', '12345');
  await user.click('.popup-phone-code .popup-button', 'Confirm');
  await user.see('.toast', 'Phone number confirmed');
  expect((await server.request('account.confirmPhone')).params.phone_code).toBe('12345');
});
