<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {SUPPORTED_NATIVE_PROVIDERS} from '@components/popups/paymentCheckoutModel';
import {createVerificationIframe} from './paymentVerification';
import cardFormattingPatterns from '@helpers/cards/cardFormattingPatterns';
import formatInputValueByPattern from '@helpers/cards/formatInputValueByPattern';
import {validateCardExpiry, validateCardNumber} from '@helpers/cards/validateCard';
import I18n from '@lib/langPack';
import Button from '@/vue/common/buttons/Button.vue';
import Grid from '@/vue/common/layout/Grid.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Select from '@/vue/common/inputs/Select.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const cardNumber = ref(props.popupProps.savedCard?.cardNumber || '');
const bank = ref();
const checking = ref(false);
const digits = computed(() => cardNumber.value.replace(/\s/g, ''));
const validNumber = computed(() => !validateCardNumber(digits.value));
const expiry = ref(props.popupProps.savedCard?.expiryFull || '');
const cvc = ref(props.popupProps.savedCard?.cvc || '');
const cardholderName = ref(props.popupProps.savedCard?.cardholderName || '');
const country = ref(props.popupProps.savedCard?.country || '');
const zip = ref(props.popupProps.savedCard?.zip || '');
const save = ref(backend.model.payment.canSaveCredentials(props.popupProps.paymentForm) ? !!props.popupProps.savedCard : false);
const submitting = ref(false);
const error = ref();
const iframeHost = ref();
let webView;

const form = computed(() => props.popupProps.paymentForm);
const formDetails = computed(() => backend.model.payment.formDetails(form.value));
const canSaveCredentials = computed(() => backend.model.payment.canSaveCredentials(form.value));
const native = computed(() => SUPPORTED_NATIVE_PROVIDERS.has(formDetails.value.nativeProvider) && !props.popupProps.method);
const nativeParams = computed(() => formDetails.value.nativeParams || {});
const countries = computed(() => (I18n.countriesList || []).filter((item) => !backend.model.auth.isCountryHidden(item)));
const countryOptions = computed(() => countries.value.map((item) => ({
  value: item.iso2,
  label: backend.model.auth.countryLabel(item)
})));
const needsName = computed(() => !!nativeParams.value.need_cardholder_name);
const needsCountry = computed(() => !!nativeParams.value.need_country);
const needsZip = computed(() => !!nativeParams.value.need_zip);
const valid = computed(() => validNumber.value &&
  !validateCardExpiry(expiry.value) && cvc.value.replace(/\D/g, '').length >= 3 &&
  (!needsName.value || !!cardholderName.value.trim()) && (!needsCountry.value || !!country.value) && (!needsZip.value || !!zip.value.trim()));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function format(value, pattern, field) {
  return formatInputValueByPattern({value, getPattern: pattern, input: field}).value;
}

function updateCardNumber(value, event) {
  const formatted = format(value, cardFormattingPatterns.cardNumber, event?.target);
  bank.value = undefined;
  error.value = undefined;
  cardNumber.value = formatted;
  if(event?.target && event.target.value !== formatted) {
    event.target.value = formatted;
  }
}

async function lookupBank() {
  if(checking.value || !validNumber.value) return;
  const number = digits.value;
  checking.value = true;
  error.value = undefined;
  try {
    const details = await backend.payments.getBankCardDetails(number);
    if(number === digits.value) bank.value = details;
  } catch{
    if(number === digits.value) error.value = 'PaymentBankUnavailable';
  } finally {
    checking.value = false;
  }
}


function updateExpiry(value, event) {
  const formatted = format(value, cardFormattingPatterns.cardExpiry, event?.target).slice(0, 5);
  expiry.value = formatted;
  if(event?.target && event.target.value !== formatted) {
    event.target.value = formatted;
  }
}

function updateCvc(value, event) {
  const formatted = String(value || '').replace(/\D/g, '').slice(0, 4);
  cvc.value = formatted;
  if(event?.target && event.target.value !== formatted) {
    event.target.value = formatted;
  }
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
    webView = createVerificationIframe({url: props.popupProps.method?.url || formDetails.value.url});
    webView.addEventListener('payment_form_submit', handleIframeSubmit);
    iframeHost.value?.append(webView.iframe);
    webView.onMount();
  }
});

onBeforeUnmount(() => {
  webView?.destroy();
  i18n.dispose?.();
});
</script>

<template lang="pug">
PopupLayout.payment-card-popup(gap="md" data-testid="payment-card-popup-content")
  template(#header="")
    Stack(direction="row" align="center" gap="md")
      button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        Icon(name="close" size="lg")
      h2.payment-card-title {{ t('PaymentCardInfo') }}
  .payment-card-frame(v-if="!native" ref="iframeHost")
  form.payment-card-form(v-else="" autocomplete="cc-number" @submit.prevent="submit")
    TextField(
      :model-value="cardNumber"
      :label="t('PaymentCardNumber')"
      type="tel"
      inputmode="numeric"
      autocomplete="cc-number"
      required
      @input="updateCardNumber"
    )
    Button(
      v-if="validNumber && !bank"
      type="button"
      variant="ghost"
      :loading="checking"
      :disabled="checking"
      @click="lookupBank"
    ) {{ t('PaymentBankLookup') }}
    Stack(v-if="bank" gap="xs")
      strong {{ bank.title }}
      Button(v-for="link in bank.links" :key="link.url" type="button" variant="ghost" @click="safeWindowOpen(link.url)") {{ link.name }}
    TextField(
      v-if="needsName"
      v-model="cardholderName"
      :label="t('Checkout.NewCard.CardholderNamePlaceholder')"
      autocomplete="cc-name"
      maxlength="255"
      required
    )
    Grid(:columns="2" gap="md")
      TextField(
        :model-value="expiry"
        :label="t('SecureId.Identity.Placeholder.ExpiryDate')"
        type="tel"
        inputmode="numeric"
        autocomplete="cc-exp"
        placeholder="MM/YY"
        required
        @input="updateExpiry"
      )
      TextField(
        :model-value="cvc"
        label="CVC"
        type="tel"
        inputmode="numeric"
        autocomplete="cc-csc"
        required
        @input="updateCvc"
      )
    Stack(v-if="needsCountry" gap="xs")
      span.payment-card-label {{ t('Country') }}
      Select(
        :model-value="country"
        :options="countryOptions"
        :placeholder="t('ChooseCountry')"
        :aria-label="t('Country')"
        full-width
        @update:model-value="country = $event"
      )
    TextField(
      v-if="needsZip"
      v-model="zip"
      :label="t('PaymentShippingZipPlaceholder')"
      autocomplete="postal-code"
      required
    )
    Checkbox(
      v-model="save"
      :disabled="!canSaveCredentials"
      :label="t('PaymentCardSavePaymentInformation')"
    )
    StateBlock(v-if="error" kind="error" compact :message="t(error)")
    Button(
      variant="primary"
      size="lg"
      type="submit"
      full-width
      :disabled="!valid || submitting"
      :loading="submitting"
    ) {{ t(submitting ? 'PleaseWait' : 'PaymentInfo.Done') }}
</template>

<style scoped>
.payment-card-popup {
  width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-5);
}

.payment-card-title {
  margin: 0;
}

.payment-card-form {
  display: grid;
  gap: var(--ds-space-4);
  margin-top: var(--ds-space-1);
}

.payment-card-label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-tight);
}

.payment-card-frame {
  min-height: min(var(--ds-size-512), 70vh);
  margin-top: var(--ds-space-1);
}
</style>
