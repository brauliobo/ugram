import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';

it('restores saved order information and looks up the issuer only on request', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const alice = world.addUser({firstName: 'Alice'});
  const shop = world.addUser({firstName: 'Shop', bot: true});
  const pw = paymentsWorld(world);
  const ledger = pw.ledger(alice.id);
  ledger.savedInfo = {_: 'paymentRequestedInfo', name: 'Alice'};
  ledger.issuers.set('424242', {
    _: 'payments.bankCardData',
    title: 'Example Bank',
    open_urls: [{_: 'bankCardOpenUrl', name: 'Bank support', url: 'https://example.com/help'}]
  });
  pw.addInvoiceMessage(shop.id, peerUser(alice), {
    title: 'Coffee',
    description: 'Dark roast',
    prices: [{label: 'Coffee', amount: 1250}],
    nameRequested: true,
    nativeProvider: 'stripe',
    buttonText: 'Order'
  });
  const {user} = await boot({server, accounts: [alice]});
  await user.click('.chatlist-chat', 'Shop');
  await user.click('.reply-markup-button.is-buy', 'Order');
  await user.see('[data-testid="payment-checkout-submit"]', '$12.50 USD');
  await user.click('.payment-item-row', 'Alice');
  const name = '[data-payment-field="name"] input';
  await user.type(name, 'Bob');
  await user.click('.payment-shipping-form button', 'Use saved order information');
  await server.request('payments.getSavedInfo');
  await user.click('.payment-shipping-form button[type="submit"]:enabled');
  await user.gone('.payment-shipping-form');
  expect(server.requestsOf('payments.validateRequestedInfo').at(-1).params.info.name).toBe('Alice');
  await user.click('.payment-item-row', 'Payment method');
  const number = '4242424242424242';
  await user.type('input[autocomplete="cc-number"]', number);
  await user.see('.payment-card-form button', 'bank details');
  expect(server.requestsOf('payments.getBankCardData')).toHaveLength(0);
  await user.click('.payment-card-form button', 'bank details');
  await user.see('.payment-card-form', 'Example Bank');
  await user.see('.payment-card-form button', 'Bank support');
  expect(server.requestsOf('payments.getBankCardData')[0].params).toEqual({number});
  expect(server.requestsOf('payments.sendPaymentForm')).toHaveLength(0);
});
