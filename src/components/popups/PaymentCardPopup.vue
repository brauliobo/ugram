<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {createVerificationIframe} from './paymentVerification';
import cardFormattingPatterns from '@helpers/cards/cardFormattingPatterns';
import formatInputValueByPattern from '@helpers/cards/formatInputValueByPattern';
import {validateCardExpiry, validateCardNumber} from '@helpers/cards/validateCard';
import I18n from '@lib/langPack';
import DsButton from '@/vue/common/DsButton.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';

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
const countryOptions = computed(() => countries.value.map((item) => ({
  value: item.iso2,
  label: item.name || item.default_name
})));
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
</script>

<template lang="pug">
DsPopupLayout.payment-card-popup(gap="md" data-testid="payment-card-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" gap="md")
      button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
      h2.payment-card-title {{ t('PaymentCardInfo') }}
  .payment-card-frame(v-if="!native" ref="iframeHost")
  form.payment-card-form(v-else="" autocomplete="cc-number" @submit.prevent="submit")
    label.payment-card-field
      span {{ t('PaymentCardNumber') }}
      input(type="tel" inputmode="numeric" autocomplete="cc-number" :value="cardNumber" @input="updateCardNumber" required)
    label.payment-card-field(v-if="needsName")
      span {{ t('Checkout.NewCard.CardholderNamePlaceholder') }}
      input(v-model="cardholderName" autocomplete="cc-name" maxlength="255" required)
    DsGrid(:columns="2" gap="md")
      label.payment-card-field
        span {{ t('SecureId.Identity.Placeholder.ExpiryDate') }}
        input(type="tel" inputmode="numeric" autocomplete="cc-exp" :value="expiry" @input="updateExpiry" placeholder="MM/YY" required)
      label.payment-card-field
        span CVC
        input(type="tel" inputmode="numeric" autocomplete="cc-csc" :value="cvc" @input="updateCvc" required)
    label.payment-card-field(v-if="needsCountry")
      span {{ t('Country') }}
      StandardSelect(
        :model-value="country"
        :options="countryOptions"
        :placeholder="t('ChooseCountry')"
        :aria-label="t('Country')"
        full-width
        @update:model-value="country = $event"
      )
    label.payment-card-field(v-if="needsZip")
      span {{ t('PaymentShippingZipPlaceholder') }}
      input(v-model="zip" autocomplete="postal-code" required)
    StandardCheckbox(
      v-model="save"
      :disabled="!form.pFlags?.can_save_credentials"
      :label="t('PaymentCardSavePaymentInformation')"
    )
    p.payment-card-error(v-if="error") {{ t(error) }}
    DsButton(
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

.payment-card-field {
  display: grid;
  gap: var(--ds-space-1-5);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-lg);
}

.payment-card-field input {
  width: 100%;
  min-height: var(--ds-space-11);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border: var(--ds-border-width-hairline) solid var(--border-color, var(--ds-white-14));
  border-radius: var(--ds-radius-md-lg);
  background: var(--secondary-bg-color);
  color: var(--text-color);
  font: inherit;
  box-sizing: border-box;
}

.payment-card-error {
  margin: 0;
  color: var(--danger-color);
}

.payment-card-frame {
  min-height: min(var(--ds-size-512), 70vh);
  margin-top: var(--ds-space-1);
}
</style>
