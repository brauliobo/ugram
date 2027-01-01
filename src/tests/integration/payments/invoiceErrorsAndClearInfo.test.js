import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {twoStepPassword} from '../../telegramApi/world/srp';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {dismissPaymentToast, openSettings} from './setup';

it('shows shipping and payment failure errors and clears saved payment and shipping info from Privacy and Security', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.password = twoStepPassword('correct-2fa', {hint: 'fav color'});
  const shopBot = world.addUser({firstName: 'ShopBot', username: 'shop_bot', bot: true});

  pw.setSavedCredentials(alice.id, {
    id: 'card_1',
    title: 'Mastercard *1234',
    savedInfo: {
      _: 'paymentRequestedInfo',
      name: 'Alice',
      email: 'alice@example.com',
      phone: '+15550100001',
      shipping_address: {
        _: 'postAddress',
        street_line1: '1 Main St',
        street_line2: '',
        city: 'Springfield',
        state: '',
        country_iso2: 'US',
        post_code: '10001'
      }
    }
  });

  const goodsMsg = pw.addInvoiceMessage(shopBot.id, peerUser(alice), {
    title: 'Coffee Beans',
    description: 'Single origin 250g',
    currency: 'USD',
    prices: [{label: 'Beans', amount: 1200}],
    test: true,
    shippingAddressRequested: true,
    nameRequested: true,
    emailRequested: true,
    phoneRequested: true,
    buttonText: 'Buy Coffee'
  });

  const {user} = await boot({server, accounts: [alice]});

  await user.click('.chatlist-chat', 'ShopBot');
  await user.click('.reply-markup-button.is-buy', 'Buy Coffee');
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-row', '1 Main St');

  // SHIPPING_NOT_AVAILABLE in shipping popup, then recover.
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', '1 Main St');
  await user.see('[data-testid="payment-shipping-popup-content"]');
  server.failNext('payments.validateRequestedInfo', 'SHIPPING_NOT_AVAILABLE');
  await user.click('[data-testid="payment-shipping-popup-content"] button[type="submit"]');
  await user.see('[data-testid="payment-shipping-popup-content"] [role="alert"]', 'SHIPPING_NOT_AVAILABLE');

  await user.click('[data-testid="payment-shipping-popup-content"] button[type="submit"]');
  await user.gone('[data-testid="payment-shipping-popup-content"]');
  const validateReqs = server.requestsOf('payments.validateRequestedInfo');
  const invoice = server.requestsOf('payments.getPaymentForm')[0].params.invoice;
  expect(invoice).toMatchObject({_: 'inputInvoiceMessage', msg_id: goodsMsg.id, peer: {user_id: shopBot.id}});
  expect(validateReqs).toHaveLength(3);
  for(const {params} of validateReqs) expect(params.invoice).toEqual(invoice);

  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Shipping method');
  await user.click('[data-testid="payment-shipping-methods-popup-content"] .shipping-methods-option', 'Express Shipping');
  await user.click('[data-testid="payment-shipping-methods-popup-content"] .shipping-methods-done');
  await user.gone('[data-testid="payment-shipping-methods-popup-content"]');

  // PAYMENT_FAILED in checkout popup after confirming saved card.
  server.failNext('payments.sendPaymentForm', 'PAYMENT_FAILED');
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.see('[data-testid="payment-card-confirmation-popup-content"]');
  await user.type('[data-testid="payment-card-confirmation-popup-content"] input[type="password"]', 'correct-2fa');
  await user.click('[data-testid="payment-card-confirmation-submit"]');
  await user.see('[data-testid="payment-checkout-popup-content"] [role="alert"]', 'PAYMENT_FAILED');
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.gone('[data-testid="payment-checkout-popup-content"]');
  const payments = server.requestsOf('payments.sendPaymentForm');
  expect(payments).toHaveLength(2);
  for(const {params} of payments) expect(params.invoice).toEqual(invoice);

  await user.see('.bubble.service', '$17.00');
  await dismissPaymentToast(user);

  // Clear saved payment & shipping info from Settings -> Privacy and Security.
  await openSettings(user);
  await user.click('[data-testid="settings-row-privacy"]');
  await user.click('[data-testid="privacy-clear-payments"]');
  await user.click('.popup-confirmation button', 'Clear');
  await user.see('.toast.is-visible', 'Payment and shipping info cleared.');

  const clearReq = await server.request('payments.clearSavedInfo');
  expect(clearReq.params.pFlags).toMatchObject({info: true, credentials: true});
  expect(pw.ledger(alice.id).savedInfo).toBeUndefined();
  expect(pw.ledger(alice.id).savedCredentials).toEqual([]);
});
