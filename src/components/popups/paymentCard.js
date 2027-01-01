import {VueRegionMode} from '@/vue';
import backend from '@backend';
import confirmationPopup from '@components/confirmationPopup';
import {createVuePopup} from './vuePopupLifecycle';
import PaymentCardPopup from './PaymentCardPopup.vue';
import './payment.scss';

export default class PopupPaymentCard {
  constructor(paymentForm, user, savedCard, method) {
    this.paymentForm = paymentForm;
    this.user = user;
    this.savedCard = savedCard;
    this.method = method;
    this.popup = createVuePopup({
      className: 'popup-payment popup-payment-card',
      closable: true,
      layoutComponent: PaymentCardPopup,
      layoutProps: {
        method,
        paymentForm,
        savedCard,
        user,
        onSubmit: (data) => this.submit(data),
        onIframeSubmit: (data) => this.submitIframe(data)
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'payment-card-popup'
    });
    this.popup.show();
  }

  async submit(data) {
    const formDetails = backend.model.payment.formDetails(this.paymentForm);
    const nativeParams = formDetails.nativeParams;
    let token;
    if(formDetails.nativeProvider === 'stripe') {
      const url = new URL('https://api.stripe.com/v1/tokens');
      const body = new URLSearchParams({
        'card[number]': data.cardNumber,
        'card[exp_month]': data.expiryMonth,
        'card[exp_year]': data.expiryYear,
        'card[cvc]': data.cvc,
        'card[address_zip]': data.zip,
        'card[address_country]': data.country,
        'card[name]': data.cardholderName
      }).toString();
      const response = await fetch(url.toString(), {
        method: 'POST',
        body,
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Bearer ${nativeParams.publishable_key}`
        }
      });
      if(!response.ok) throw new Error('Card tokenization failed');
      token = await response.json();
    } else if(formDetails.nativeProvider === 'smartglocal') {
      const response = await fetch(nativeParams.tokenize_url || 'https://tgb.smart-glocal.com/cds/v1/tokenize/card', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'X-PUBLIC-TOKEN': nativeParams.public_token
        },
        body: JSON.stringify({card: {
          number: data.cardNumber.replace(/[^\d]+/g, ''),
          expiration_month: data.expiryMonth,
          expiration_year: data.expiryYear,
          security_code: data.cvc.replace(/[^\d]+/g, '')
        }})
      });
      const json = await response.json();
      token = {type: 'card', token: json.data.token};
    }
    return this.finish({token, card: data});
  }

  async submitIframe(data) {
    const result = this.finish({token: data.credentials, card: {title: data.title, save: false}});
    if(!this.method && backend.model.payment.canSaveCredentials(this.paymentForm)) {
      confirmationPopup({
        titleLangKey: 'PaymentCardSavePaymentInformation',
        descriptionLangKey: 'PaymentCardSavePaymentInformationInfoLine1',
        button: {langKey: 'Save'}
      }).then(() => {
        result.card.save = true;
      }, () => undefined);
    }
    return result;
  }

  finish(result) {
    this.popup.dispatchEvent('finish', result);
    this.popup.hide();
    return result;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.popup.destroy();
  }
}
