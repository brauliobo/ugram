import {choosePhone, loggedOut, PHONE, seeChats, submitPhone, typeCode} from '../accounts/signIn';
import {submitLocalCardFrame} from '../payments/setup';

it('checks the paid login invoice before accepting a phone code', async() => {
  const {server, user} = await loggedOut((server, alice) => {
    const provider = server.world.addUser({firstName: 'Checkout', bot: true});
    alice.loginFee = {botId: provider.id, amount: 199};
  });
  await choosePhone(user);
  await submitPhone(user, PHONE);
  await user.see('[data-testid=login-payment]', '7-day');
  await user.click('[data-testid=login-payment-pay]', '$1.99');
  await user.click('[data-testid=payment-checkout-popup-content] .payment-item-row', 'Payment method');
  await submitLocalCardFrame(user);
  await user.click('[data-testid=payment-checkout-submit]');
  await user.see('[data-testid=auth-code-card]', 'SMS');
  const {params} = await server.request('auth.checkPaidAuth');
  expect(params.form_id).toBe((await server.request('payments.sendPaymentForm')).params.form_id);
  await typeCode(user, '12345');
  await seeChats(user);
});
