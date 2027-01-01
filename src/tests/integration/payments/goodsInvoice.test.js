import {boot} from '../app';
import {peerUser} from '../chat';
import {TelegramServer} from '../../telegramApi/server';
import {twoStepPassword} from '../../telegramApi/world/srp';
import {paymentsWorld} from '../../telegramApi/world/payments';
import {submitLocalCardFrame} from './setup';

it('pays goods invoices with shipping, tips, terms, wrong then right 2FA password, or a local card form, and opens receipts', async() => {
  const server = new TelegramServer();
  const {world} = server;
  const pw = paymentsWorld(world);
  const alice = world.addUser({firstName: 'Alice', phone: '15550100001'});
  alice.password = twoStepPassword('correct-2fa', {hint: 'fav color'});
  const shopBot = world.addUser({firstName: 'ShopBot', username: 'shop_bot', bot: true});
  pw.setSavedCredentials(alice.id, {id: 'card_1', title: 'Mastercard *1234'});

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
    suggestedTipAmounts: [100, 250],
    maxTipAmount: 500,
    termsUrl: 'https://example.com/terms',
    buttonText: 'Buy Coffee'
  });

  const localCardMsg = pw.addInvoiceMessage(shopBot.id, peerUser(alice), {
    title: 'Tea Tin',
    description: 'Loose leaf 100g',
    currency: 'USD',
    prices: [{label: 'Tea', amount: 800}],
    test: true,
    buttonText: 'Buy Tea'
  });

  const {user} = await boot({server, accounts: [alice]});

  await user.see('.chatlist-chat', 'ShopBot');
  await user.click('.chatlist-chat', 'ShopBot');
  await user.see('.reply-markup-button.is-buy', 'Buy Coffee');
  await user.click('.reply-markup-button.is-buy', 'Buy Coffee');

  await user.see('[data-testid="payment-checkout-popup-content"]', 'Coffee Beans');
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-prices-price.is-total', '$12.00');
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Payment method');

  // Terms checkbox gates the pay button; configure shipping first.
  await user.see('[data-testid="payment-checkout-submit"][disabled]');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Shipping address');
  await user.see('[data-testid="payment-shipping-popup-content"]');
  await user.type('[data-testid="payment-shipping-popup-content"] input[aria-label="Address 1 (Street)"]', '1 Main St');
  await user.type('[data-testid="payment-shipping-popup-content"] input[aria-label="City"]', 'Springfield');
  await user.click('[data-testid="payment-shipping-popup-content"] button[aria-label="Country"]');
  await user.click('.standard-select-option', 'United States');
  await user.type('[data-testid="payment-shipping-popup-content"] input[aria-label="Postcode"]', '10001');
  await user.type('[data-testid="payment-shipping-popup-content"] [data-payment-field="name"] input', 'Alice');
  await user.type('[data-testid="payment-shipping-popup-content"] [data-payment-field="email"] input', 'alice@example.com');
  await user.type('[data-testid="payment-shipping-popup-content"] [data-payment-field="phone"] input', '+15550100001');
  await user.click('[data-testid="payment-shipping-popup-content"] button[type="submit"]');

  // Pick Express Shipping ($5.00) and tip ($2.50) -> total $19.50.
  await user.gone('[data-testid="payment-shipping-popup-content"]');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Shipping method');
  await user.see('[data-testid="payment-shipping-methods-popup-content"]');
  await user.click('[data-testid="payment-shipping-methods-popup-content"] .shipping-methods-option', 'Express Shipping');
  await user.click('[data-testid="payment-shipping-methods-popup-content"] .shipping-methods-done');
  await user.gone('[data-testid="payment-shipping-methods-popup-content"]');

  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-tips-tip', '2.50');
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-prices-price.is-total', '$19.50');

  await user.see('[data-testid="payment-checkout-submit"][disabled]');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-checkout-terms input[type="checkbox"]');
  await user.gone('[data-testid="payment-checkout-submit"][disabled]');

  // Saved card asks for 2FA password: wrong password fails, then right password succeeds.
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.see('[data-testid="payment-card-confirmation-popup-content"]');
  await user.see('[data-testid="payment-card-confirmation-popup-content"]', 'Mastercard *1234');
  await user.see('[data-testid="payment-card-confirmation-popup-content"] label', 'fav color');
  await user.type('[data-testid="payment-card-confirmation-popup-content"] input[type="password"]', 'wrong-pass');
  await user.click('[data-testid="payment-card-confirmation-submit"]');
  await user.see('[data-testid="payment-card-confirmation-error"]');

  await user.type('[data-testid="payment-card-confirmation-popup-content"] input[type="password"]', 'correct-2fa');
  await user.click('[data-testid="payment-card-confirmation-submit"]');
  await user.gone('[data-testid="payment-checkout-popup-content"]');

  const goodsPayReq = await server.request('payments.sendPaymentForm', (p) => p.invoice.msg_id === goodsMsg.id);
  expect(goodsPayReq.params.tip_amount).toBe(250);
  expect(goodsPayReq.params.shipping_option_id).toBe('express');
  expect(goodsPayReq.params.credentials._).toBe('inputPaymentCredentialsSaved');

  await user.see('.bubble.service', '$19.50');
  await user.see('.toast.is-visible');
  await user.click('.chat');
  await user.gone('.toast.is-visible');

  await user.see('.reply-markup-button.is-buy.is-receipt', 'Show Receipt');
  await user.click('.reply-markup-button.is-buy.is-receipt', 'Show Receipt');
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-prices-price.is-total', '$19.50');
  await user.click('[data-testid="payment-checkout-submit"]', 'Done');
  await user.gone('[data-testid="payment-checkout-popup-content"]');

  // Second goods invoice paid with a new card via local iframe form (no external payment provider).
  await user.click('.reply-markup-button.is-buy', 'Buy Tea');
  await user.see('[data-testid="payment-checkout-popup-content"]', 'Tea Tin');
  await user.click('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Payment method');
  await submitLocalCardFrame(user, {title: 'Visa *4242', token: 'tok_tea'});
  await user.see('[data-testid="payment-checkout-popup-content"] .payment-item-row', 'Visa *4242');
  await user.click('[data-testid="payment-checkout-submit"]');
  await user.gone('[data-testid="payment-checkout-popup-content"]');

  const teaPayReq = await server.request('payments.sendPaymentForm', (p) => p.invoice.msg_id === localCardMsg.id);
  expect(teaPayReq.params.credentials._).toBe('inputPaymentCredentials');
});
