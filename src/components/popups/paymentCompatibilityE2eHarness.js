import backend from '@backend';
import {PaymentCheckoutController} from './paymentCheckoutController';

function createInvoice(options = {}) {
  return {
    _: 'invoice',
    currency: 'USD',
    prices: [{label: 'Premium subscription', amount: 1200}],
    suggested_tip_amounts: [100, 250, 500],
    max_tip_amount: 1000,
    pFlags: {},
    ...options
  };
}

export async function mountPaymentCompatibilityE2E(options = {}) {
  const paymentForm = {
    _: options.receipt ? 'payments.paymentReceipt' : 'payments.paymentForm',
    form_id: 'payment-e2e-form',
    title: 'Demo checkout',
    description: 'Provider checkout compatibility flow',
    invoice: createInvoice(options.invoice),
    ...options.paymentForm
  };
  Object.assign(backend.payments, {
    validateRequestedInfo: async(inputInvoice, info) => ({...info, id: 'requested-info'}),
    sendPaymentForm: async() => ({_: 'payments.paymentResult'})
  });
  Object.assign(backend.privacy, {
    getPasswordState: async() => ({})
  });
  const model = new PaymentCheckoutController({
    inputInvoice: {_: 'inputInvoiceMessage', msg_id: 42},
    isReceipt: options.receipt,
    message: options.message
  });
  await model.setPaymentForm(paymentForm);
  window.__paymentCompatibilityE2E = {
    getState: () => ({...model.getSnapshot()}),
    close: () => model.close('cancelled')
  };
  return model;
}
