import {chatWithBob, openChat, peerUser} from '../chat';
import {paymentsWorld} from '../../telegramApi/world/payments';

it('looks up the issuer only when the recipient opens a card number in a message', async() => {
  const number = '4242424242424242';
  const {server, user} = await chatWithBob((world, alice, bob) => {
    paymentsWorld(world).ledger(alice.id).issuers.set('424242', {
      _: 'payments.bankCardData',
      title: 'Example Bank',
      open_urls: [{_: 'bankCardOpenUrl', name: 'Bank support', url: 'https://example.com/help'}]
    });
    world.send(bob.id, peerUser(alice), {
      text: 'Card: ' + number,
      entities: [{_: 'messageEntityBankCard', offset: 6, length: number.length}]
    });
  });
  await openChat(user, 'Bob');
  await user.see('.bubble a.bank-card', number);
  expect(server.requestsOf('payments.getBankCardData')).toHaveLength(0);
  const hold = server.hold('payments.getBankCardData');
  await user.click('.bubble a.bank-card', number);
  await hold.next();
  await user.see('.popup-bank-card', 'Loading');
  expect(server.requestsOf('payments.getBankCardData').map(({params}) => params)).toEqual([{number}]);
  hold.release();
  await user.see('.popup-bank-card', 'Example Bank');
  await user.see('.popup-bank-card button', 'Bank support');
  await user.see('.popup-bank-card', 'Copy card number');
});
