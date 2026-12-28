<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {createI18nAdapter} from '@/vue/adapters';
import {createVerificationIframe} from './paymentVerification';
import cardFormattingPatterns from '@helpers/cards/cardFormattingPatterns';
import formatInputValueByPattern from '@helpers/cards/formatInputValueByPattern';
import {validateCardExpiry, validateCardNumber} from '@helpers/cards/validateCard';
import I18n from '@lib/langPack';
import styles from './paymentCardPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const cardNumber = ref(props.popupProps.savedCard?.cardNumber || '');
const expiry = ref(props.popupProps.savedCard?.expiryFull || '');
const cvc = ref(props.popupProps.savedCard?.cvc || '');
const cardholderName = ref(props.popupProps.savedCard?.cardholderName || '');
const country = ref(props.popupProps.savedCard?.country || '');
const zip = ref(props.popupProps.savedCard?.zip || '');
const save = ref(props.popupProps.paymentForm?.pFlags?.can_save_credentials ? !!props.popupProps.savedCard : false);
const submitting = ref(false);
const error = ref();
const iframeHost = ref();
let webView;

const form = computed(() => props.popupProps.paymentForm || {});
const native = computed(() => ['stripe', 'smartglocal'].includes(form.value.native_provider) && !props.popupProps.method);
const nativeParams = computed(() => {
  try {
    return JSON.parse(form.value.native_params?.data || '{}');
  } catch{
    return {};
  }
});
const countries = computed(() => (I18n.countriesList || []).filter((item) => !item.pFlags?.hidden));
const needsName = computed(() => !!nativeParams.value.need_cardholder_name);
const needsCountry = computed(() => !!nativeParams.value.need_country);
const needsZip = computed(() => !!nativeParams.value.need_zip);
const valid = computed(() => !validateCardNumber(cardNumber.value.replace(/\s/g, '')) &&
  !validateCardExpiry(expiry.value) && cvc.value.replace(/\D/g, '').length >= 3 &&
  (!needsName.value || !!cardholderName.value.trim()) && (!needsCountry.value || !!country.value) && (!needsZip.value || !!zip.value.trim()));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function format(value, pattern, field) {
  return formatInputValueByPattern({value, getPattern: pattern, input: field}).value;
}

function updateCardNumber(event) {
  cardNumber.value = format(event.target.value, cardFormattingPatterns.cardNumber, event.target);
}

function updateExpiry(event) {
  expiry.value = format(event.target.value, cardFormattingPatterns.cardExpiry, event.target).slice(0, 5);
}

function updateCvc(event) {
  cvc.value = event.target.value.replace(/\D/g, '').slice(0, 4);
}

function data() {
  const [expiryMonth, expiryYear] = expiry.value.split('/');
  return {cardNumber: cardNumber.value, expiryFull: expiry.value, expiryMonth, expiryYear, cvc: cvc.value, cardholderName: cardholderName.value || undefined, country: country.value || undefined, zip: zip.value || undefined, save: save.value};
}

async function submit() {
  if(!valid.value || submitting.value) return;
  submitting.value = true;
  error.value = undefined;
  try {
    await props.popupProps.onSubmit?.(data());
  } catch(err) {
    error.value = err?.type || 'Error.AnError';
  } finally {
    submitting.value = false;
  }
}

function handleIframeSubmit(event) {
  props.popupProps.onIframeSubmit?.(event);
}

onMounted(() => {
  if(!native.value) {
    webView = createVerificationIframe({url: props.popupProps.method?.url || form.value.url});
    webView.addEventListener('payment_form_submit', handleIframeSubmit);
    iframeHost.value?.append(webView.iframe);
    webView.onMount();
  }
});

onBeforeUnmount(() => {
  webView?.destroy();
  i18n.dispose?.();
});

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="payment-card-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t('PaymentCardInfo') }}
  div(v-if="!native" ref="iframeHost" :class="styles.frame")
  form(v-else :class="styles.form" autocomplete="cc-number" @submit.prevent="submit")
    label(:class="styles.field")
      span {{ t('PaymentCardNumber') }}
      input(type="tel" inputmode="numeric" autocomplete="cc-number" :value="cardNumber" @input="updateCardNumber" required)
    label(v-if="needsName" :class="styles.field")
      span {{ t('Checkout.NewCard.CardholderNamePlaceholder') }}
      input(v-model="cardholderName" autocomplete="cc-name" maxlength="255" required)
    div(:class="styles.row")
      label(:class="styles.field")
        span {{ t('SecureId.Identity.Placeholder.ExpiryDate') }}
        input(type="tel" inputmode="numeric" autocomplete="cc-exp" :value="expiry" @input="updateExpiry" placeholder="MM/YY" required)
      label(:class="styles.field")
        span CVC
        input(type="tel" inputmode="numeric" autocomplete="cc-csc" :value="cvc" @input="updateCvc" required)
    label(v-if="needsCountry" :class="styles.field")
      span {{ t('Country') }}
      select(v-model="country" required)
        option(value="") {{ t('ChooseCountry') }}
        option(v-for="item in countries" :key="item.iso2" :value="item.iso2") {{ item.name || item.default_name }}
    label(v-if="needsZip" :class="styles.field")
      span {{ t('PaymentShippingZipPlaceholder') }}
      input(v-model="zip" autocomplete="postal-code" required)
    label(:class="styles.checkbox")
      input(v-model="save" type="checkbox" :disabled="!form.pFlags?.can_save_credentials")
      span {{ t('PaymentCardSavePaymentInformation') }}
    p(v-if="error" :class="styles.error") {{ t(error) }}
    button.btn-primary(type="submit" :disabled="!valid || submitting") {{ t(submitting ? 'PleaseWait' : 'PaymentInfo.Done') }}
</template>
