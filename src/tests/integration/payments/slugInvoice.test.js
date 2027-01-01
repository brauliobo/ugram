import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {submitLocalCardFrame} from './setup';

it('opens a slug invoice link directly through payments.getPaymentForm and completes checkout', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  const shopBot = world.addUser({firstName: 'ShopBot', username: 'shop_bot', bot: true});

  pw.addInvoiceSlug('espresso', shopBot.id, {
    title: 'Espresso Pack',
    description: 'Single roast 500g',
    currency: 'USD',
    prices: [{label: 'Espresso', amount: 1500}],
    shippingAddressRequested: true,
    nameRequested: true,
    test: true
  });

  world.send(shopBot.id, peerUser(alice), {
    text: 'Order here: https://t.me/$espresso',
    entities: [{_: 'messageEntityUrl', offset: 12, length: 22}]
  });

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.chatlist-chat', 'ShopBot');
  await user.see('.bubble .translatable-message', 'https://t.me/$espresso');
  await user.click('.bubble .translatable-message a.anchor-url');

  const formReq = await server.request('payments.getPaymentForm', (p) => p.invoice?._ === 'inputInvoiceSlug');
  expect(formReq.params.invoice).toEqual({_: 'inputInvoiceSlug', slug: 'espresso'});

  await user.see('[data-testid="payment-checkout-popup-content"]', 'Espresso Pack');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Shipping address');
  await user.see('[data-testid="payment-shipping-popup-content"]');
  await user.type('[data-testid="payment-shipping-popup-content"] input[aria-label="Address 1 (Street)"]', '1 Main St');
  await user.type('[data-testid="payment-shipping-popup-content"] input[aria-label="City"]', 'Springfield');
  await user.click('[data-testid="payment-shipping-popup-content"] button[aria-label="Country"]');
  await user.click('.standard-select-option', 'United States');
  await user.type('[data-testid="payment-shipping-popup-content"] input[aria-label="Postcode"]', '10001');
  await user.type('[data-testid="payment-shipping-popup-content"] [data-payment-field="name"] input', 'Alice');

  server.failNext('payments.validateRequestedInfo', 'SHIPPING_NOT_AVAILABLE');
  await user.click('[data-testid="payment-shipping-popup-content"] button[type="submit"]');
  await user.see('[data-testid="payment-shipping-popup-content"] [role="alert"]', 'SHIPPING_NOT_AVAILABLE');

  await user.click('[data-testid="payment-shipping-popup-content"] button[type="submit"]');
  await user.gone('[data-testid="payment-shipping-popup-content"]');
  const validateReqs = server.requestsOf('payments.validateRequestedInfo');
  expect(validateReqs).toHaveLength(2);
  expect(validateReqs[1].params.invoice).toEqual({_: 'inputInvoiceSlug', slug: 'espresso'});

  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-prices-price.is-total', '$17.00');

  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Payment method');
  await submitLocalCardFrame(user, {title: 'Visa *4242', token: 'tok_espresso'});
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Visa *4242');

  server.failNext('payments.sendPaymentForm', 'PAYMENT_FAILED');
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.see('[data-testid="payment-checkout-popup-content"] [role="alert"]', 'PAYMENT_FAILED');

  await user.click('[data-testid="payment-checkout-submit"]');
  await user.gone('[data-testid="payment-checkout-popup-content"]');

  const payReqs = server.requestsOf('payments.sendPaymentForm');
  expect(payReqs).toHaveLength(2);
  expect(payReqs[1].params.invoice).toEqual({_: 'inputInvoiceSlug', slug: 'espresso'});
  await user.see('.bubble.service', '$17.00');
});
