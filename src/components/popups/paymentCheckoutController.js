import {VueRegionMode} from '@/vue';
import accumulate from '@helpers/array/accumulate';
import {formatPhoneNumber} from '@helpers/formatPhoneNumber';
import makeError from '@helpers/makeError';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import I18n from '@lib/langPack';
import {getCardDetailsInfo} from './paymentCheckoutModel';
import PaymentCheckoutPopup from './PaymentCheckoutPopup.vue';
import {createVuePopup} from './vuePopupLifecycle';
import './payment.scss';
import backend from '@backend';
import {
  BackendErrorKind,
  ExtendedMediaKind,
  PaymentCredentialsKind,
  PaymentFormKind,
  PaymentReceiptKind,
  PaymentResultKind
} from '@backend/model';

const USE_NATIVE_SYMBOL = true;

function createRows(controller) {
  const {invoice} = controller;
  const rows = [{
    action: 'method',
    icon: controller.cardIcon || 'card',
    key: 'PaymentCheckoutMethod',
    title: controller.cardTitle || controller.t('PaymentCheckoutMethod'),
    subtitle: controller.cardTitle ? controller.t('PaymentCheckoutMethod') : ''
  }, {
    action: undefined,
    icon: 'person',
    key: 'PaymentCheckoutProvider',
    title: controller.providerTitle,
    subtitle: controller.t('PaymentCheckoutProvider')
  }];
  if(backend.model.payment.isShippingAddressRequested(invoice)) {
    rows.push({
      action: controller.isReceipt ? undefined : 'shipping-address',
      icon: 'location',
      key: 'PaymentShippingAddress',
      title: controller.shippingTitle || controller.t('PaymentShippingAddress'),
      subtitle: controller.shippingTitle ? controller.t('PaymentShippingAddress') : ''
    }, {
      action: controller.isReceipt ? undefined : 'shipping-method',
      icon: 'shipping',
      key: 'PaymentCheckoutShippingMethod',
      title: controller.shippingOption?.title || controller.t('PaymentCheckoutShippingMethod'),
      subtitle: controller.shippingOption ? '' : controller.t('PaymentCheckoutShippingMethod')
    });
  }
  if(backend.model.payment.isNameRequested(invoice)) rows.push({action: controller.isReceipt ? undefined : 'name', icon: 'person', key: 'PaymentCheckoutName', title: controller.savedInfo?.name || controller.t('PaymentCheckoutName'), subtitle: controller.savedInfo?.name ? controller.t('PaymentCheckoutName') : ''});
  if(backend.model.payment.isEmailRequested(invoice)) rows.push({action: controller.isReceipt ? undefined : 'email', icon: 'mention', key: 'PaymentShippingEmailPlaceholder', title: controller.savedInfo?.email || controller.t('PaymentShippingEmailPlaceholder'), subtitle: controller.savedInfo?.email ? controller.t('PaymentShippingEmailPlaceholder') : ''});
  if(backend.model.payment.isPhoneRequested(invoice)) rows.push({action: controller.isReceipt ? undefined : 'phone', icon: 'phone', key: 'PaymentCheckoutPhoneNumber', title: controller.savedInfo?.phone ? `+${formatPhoneNumber(controller.savedInfo.phone).formatted}` : controller.t('PaymentCheckoutPhoneNumber'), subtitle: controller.savedInfo?.phone ? controller.t('PaymentCheckoutPhoneNumber') : ''});
  return rows;
}

export class PaymentCheckoutController {
  constructor(options = {}) {
    this.options = options;
    this.subscribers = new Set();
    this.result = 'cancelled';
    this.snapshot = {loading: true, error: undefined, rows: [], prices: [], tips: [], total: '', payLabel: '', title: '', description: '', providerTitle: ''};
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-checkout',
      closable: true,
      layoutComponent: PaymentCheckoutPopup,
      layoutProps: {model: this},
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-checkout-popup'
    });
    this.popup.addEventListener('close', () => {
      if(!this.settled) this.dispatchFinish(this.result === 'pending' ? 'failed' : this.result);
    });
  }

  t(key, args) { return I18n.format(key, true, args); }
  getSnapshot() { return this.snapshot; }
  subscribe(listener) { this.subscribers.add(listener); return () => this.subscribers.delete(listener); }
  update(patch) {
    this.snapshot = {...this.snapshot, ...patch};
    for(const listener of this.subscribers) listener(this.snapshot);
  }

  async setPaymentForm(paymentForm) {
    this.paymentForm = paymentForm;
    this.inputInvoice = this.options.inputInvoice;
    this.popup.show();
    try {
      await this.load();
    } catch(error) {
      this.update({loading: false, error: error?.message || this.t('Error.AnError')});
      this.result = 'failed';
    }
  }

  async load() {
    const {paymentForm, options} = this;
    const mediaInvoice = options.message?.media;
    const formDetails = backend.model.payment.formDetails(paymentForm);
    this.formDetails = formDetails;
    this.isReceipt = options.isReceipt ?? (mediaInvoice ? !!backend.model.media.receiptMessageId(mediaInvoice) || backend.model.media.extendedMediaKind(backend.model.media.extendedMedia(mediaInvoice)) === ExtendedMediaKind.FULL : backend.model.payment.receiptKind(paymentForm) === PaymentReceiptKind.REGULAR);
    this.isStars = backend.model.payment.formKind(paymentForm) === PaymentFormKind.STARS;
    this.invoice = formDetails.invoice;
    this.invoiceDetails = backend.model.payment.invoiceDetails(this.invoice);
    this.currency = this.invoiceDetails.currency;
    this.savedInfo = backend.model.payment.requestedInfoDetails(formDetails.savedInfo);
    this.savedCredentials = formDetails.savedCredentials?.[0];
    const validation = !this.isReceipt && formDetails.savedInfo ? backend.payments.validateRequestedInfo({invoice: this.inputInvoice, info: formDetails.savedInfo}).catch(() => undefined) : undefined;
    const password = this.savedCredentials ? backend.privacy.getTwoFactorState() : undefined;
    const provider = !this.isStars && formDetails.providerPeerId ? getPeerTitle({peerId: formDetails.providerPeerId, plainText: true}) : '';
    [this.lastRequestedInfo, this.passwordState, this.providerTitle] = await Promise.all([validation, password, provider]);
    this.providerTitle = this.providerTitle || formDetails.credentialsTitle || '';
    this.title = mediaInvoice?.title || formDetails.title || '';
    this.description = mediaInvoice?.description || formDetails.description || '';
    this.totalAmount = accumulate(this.invoiceDetails.prices.map(({amount}) => +amount), 0);
    this.shippingOption = formDetails.shipping;
    const addr = this.savedInfo?.shippingAddress;
    this.shippingTitle = addr ? [addr.city, addr.streetLine1, addr.streetLine2].filter(Boolean).join(', ') : '';
    this.tipAmount = this.isReceipt ? +(formDetails.tipAmount || 0) : 0;
    this.rebuild();
  }

  wrapAmount(amount, skipSymbol = false) { return paymentsWrapCurrencyAmount(amount, this.currency, skipSymbol, USE_NATIVE_SYMBOL, true); }

  rebuild() {
    const canTip = (this.invoiceDetails.maxTipAmount !== undefined && !this.isReceipt) || !!this.formDetails.tipAmount;
    const tips = canTip ? (this.invoiceDetails.suggestedTipAmounts || []).map((amount) => ({amount: +amount, label: this.wrapAmount(amount)})) : [];
    const shippingAmount = accumulate(this.shippingOption?.prices?.map(({amount}) => +amount) || [], 0);
    const total = this.totalAmount + this.tipAmount + shippingAmount;
    this.update({
      loading: false,
      title: this.title,
      description: this.description,
      receipt: this.isReceipt,
      test: backend.model.payment.isInvoiceTest(this.invoice),
      providerTitle: this.providerTitle,
      prices: this.invoiceDetails.prices.map((price) => ({label: price.label, amount: this.wrapAmount(price.amount)})),
      tips,
      tipAmount: this.tipAmount,
      total: this.wrapAmount(total),
      payLabel: this.isReceipt ? this.t('Done') : this.t('PaymentCheckoutPay', [this.wrapAmount(total)]),
      rows: createRows(this),
      terms: !this.isReceipt && (backend.model.payment.isInvoiceRecurring(this.invoice) || this.invoiceDetails.termsUrl),
      termsAccepted: false
    });
  }

  setTip(amount) {
    this.tipAmount = Math.min(+amount || 0, +(this.invoiceDetails.maxTipAmount || 0));
    this.rebuild();
  }
  setTermsAccepted(value) { this.update({termsAccepted: !!value}); }

  async chooseMethod() {
    const [{default: PopupPaymentCard}, {default: PopupPaymentMethods}] = await Promise.all([
      import('./paymentCard'),
      import('./paymentMethods')
    ]);
    let popup;
    if(this.formDetails.additionalMethods) {
      popup = await new PopupPaymentMethods(this.paymentForm, undefined, this.previousCardDetails).waitForMethodPopup();
      if(!popup) return;
    } else popup = new PopupPaymentCard(this.paymentForm, undefined, this.previousCardDetails);
    popup.addEventListener('finish', ({token, card}) => {
      this.previousToken = token;
      this.previousCardDetails = card;
      const info = getCardDetailsInfo(card);
      this.cardTitle = info.title;
      this.cardIcon = info.icon || info.brand.toLowerCase();
      this.rebuild();
    });
  }

  async chooseShipping(focus) {
    if(this.isReceipt) return;
    const {default: PopupPaymentShipping} = await import('./paymentShipping');
    new PopupPaymentShipping(this.paymentForm, this.inputInvoice, focus, this.savedInfo).addEventListener('finish', ({shippingAddress, requestedInfo}) => {
      this.lastRequestedInfo = requestedInfo;
      this.savedInfo = backend.model.payment.requestedInfoDetails(shippingAddress);
      const addr = this.savedInfo?.shippingAddress;
      this.shippingTitle = addr ? [addr.city, addr.streetLine1, addr.streetLine2].filter(Boolean).join(', ') : '';
      this.rebuild();
    });
  }

  async chooseShippingMethod() {
    if(!backend.model.payment.validatedInfoDetails(this.lastRequestedInfo)?.shippingOptions) return;
    const {default: PopupPaymentShippingMethods} = await import('./paymentShippingMethods');
    new PopupPaymentShippingMethods(this.paymentForm, this.lastRequestedInfo, this.shippingOption).addEventListener('finish', (option) => {
      this.shippingOption = option;
      this.rebuild();
    });
  }

  async action(action) {
    if(action === 'method') return this.chooseMethod();
    if(action === 'shipping-address') return this.chooseShipping();
    if(action === 'shipping-method') return this.chooseShippingMethod();
    if(['name', 'email', 'phone'].includes(action)) return this.chooseShipping(action);
  }

  async submit() {
    if(this.snapshot.loading) return false;
    if(this.isReceipt) return this.close('paid');
    if(this.snapshot.terms && !this.snapshot.termsAccepted) return false;
    if(backend.model.payment.isShippingAddressRequested(this.invoice) && !this.lastRequestedInfo) return this.chooseShipping();
    if(backend.model.payment.isShippingAddressRequested(this.invoice) && !this.shippingOption && backend.model.payment.validatedInfoDetails(this.lastRequestedInfo)?.shippingOptions) return this.chooseShippingMethod();
    const missing = backend.model.payment.isNameRequested(this.invoice) && !this.savedInfo?.name ? 'name' : backend.model.payment.isEmailRequested(this.invoice) && !this.savedInfo?.email ? 'email' : backend.model.payment.isPhoneRequested(this.invoice) && !this.savedInfo?.phone ? 'phone' : undefined;
    if(missing) return this.chooseShipping(missing);
    if(!this.previousCardDetails && !this.lastTmpPassword) {
      if(!this.savedCredentials) return this.chooseMethod();
      const passwordState = this.passwordState || await backend.privacy.getTwoFactorState();
      const {default: PopupPaymentCardConfirmation} = await import('./paymentCardConfirmation');
      new PopupPaymentCardConfirmation(this.savedCredentials.title, passwordState).addEventListener('finish', (tmpPassword) => {
        this.passwordState = undefined;
        this.lastTmpPassword = tmpPassword;
        void this.submit();
        const tmpDetails = backend.model.payment.temporaryPasswordDetails(tmpPassword);
        window.setTimeout(() => {
          if(this.lastTmpPassword === tmpPassword) this.lastTmpPassword = undefined;
        }, Math.max(0, tmpDetails.validUntil - Math.floor(Date.now() / 1000) - 5) * 1000);
      });
      return false;
    }
    this.update({loading: true, error: undefined});
    const credentials = this.lastTmpPassword ?
      backend.model.input.paymentCredentials({
        kind: PaymentCredentialsKind.SAVED,
        id: this.savedCredentials.id,
        tmpPassword: backend.model.payment.temporaryPasswordDetails(this.lastTmpPassword).tmpPassword
      }) :
      backend.model.input.paymentCredentials({
        kind: PaymentCredentialsKind.NEW,
        data: this.previousToken.token ? this.previousToken : {type: this.previousToken.type, id: this.previousToken.id},
        save: this.previousCardDetails.save
      });
    try {
      this.result = 'pending';
      const paymentResult = await backend.payments.sendPaymentForm({
        invoice: this.inputInvoice,
        formId: this.formDetails.formId,
        requestedInfoId: backend.model.payment.validatedInfoDetails(this.lastRequestedInfo)?.id,
        shippingOptionId: this.shippingOption?.id,
        credentials,
        tipAmount: this.tipAmount
      });
      if(backend.model.payment.resultKind(paymentResult) === PaymentResultKind.COMPLETED) return this.close('paid');
      await this.verify(paymentResult.url, !backend.model.media.extendedMedia(this.options.message?.media));
      return true;
    } catch(error) {
      const kind = backend.model.error.kind(error);
      if(kind === BackendErrorKind.CHECKOUT_TIMEOUT) error.handled = true;
      if(kind === BackendErrorKind.PAYMENT_AUTH_EXPIRED) this.passwordState = this.lastTmpPassword = undefined;
      this.result = 'failed';
      this.update({loading: false, error: error.message || this.t('Error.AnError')});
      return false;
    }
  }

  async verify(url, openPathAfter) {
    const {default: PopupPaymentVerification} = await import('./paymentVerification');
    await new Promise((resolve, reject) => {
      const popup = new PopupPaymentVerification(url, openPathAfter);
      popup.addEventListener('finish', () => { this.close('paid'); resolve(); });
      popup.addEventListener('close', () => {
        if(this.result !== 'paid') {
          this.result = 'failed';
          reject(makeError(undefined, 'payment not finished'));
        }
      });
    });
  }

  dispatchFinish(result) {
    if(this.settled) return;
    this.settled = true;
    this.result = result;
    this.popup.dispatchEvent('finish', result);
  }
  close(result = this.result === 'pending' ? 'failed' : this.result) { this.dispatchFinish(result); this.popup.forceHide(); }
  addEventListener(...args) { return this.popup.addEventListener(...args); }
  dispatchEvent(...args) { return this.popup.dispatchEvent(...args); }
  show(...args) { this.popup.show(...args); return this; }
  hide(...args) { return this.popup.hide(...args); }
  forceHide(...args) { return this.popup.forceHide(...args); }
}

export {getCardDetailsInfo};
