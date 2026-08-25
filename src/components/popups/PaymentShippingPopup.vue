<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import I18n from '@lib/langPack';
import matchEmail from '@lib/richTextProcessor/matchEmail';
import styles from './paymentShippingPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const invoice = computed(() => props.popupProps.paymentForm?.invoice || {});
const saved = computed(() => props.popupProps.paymentForm?.saved_info || {});
const countries = computed(() => (I18n.countriesList || []).filter((item) => !item.pFlags?.hidden));
const name = ref(saved.value.name || '');
const email = ref(saved.value.email || '');
const phone = ref(saved.value.phone || '');
const street1 = ref(saved.value.shipping_address?.street_line1 || '');
const street2 = ref(saved.value.shipping_address?.street_line2 || '');
const city = ref(saved.value.shipping_address?.city || '');
const state = ref(saved.value.shipping_address?.state || '');
const country = ref(saved.value.shipping_address?.country_iso2 || '');
const postcode = ref(saved.value.shipping_address?.post_code || '');
const save = ref(true);
const submitting = ref(false);
const error = ref();

const asksAddress = computed(() => !!invoice.value.pFlags?.shipping_address_requested);
const asksName = computed(() => !!invoice.value.pFlags?.name_requested);
const asksEmail = computed(() => !!invoice.value.pFlags?.email_requested);
const asksPhone = computed(() => !!invoice.value.pFlags?.phone_requested);
const validEmail = computed(() => {
  const match = matchEmail(email.value);
  return !!match && match[0] === email.value;
});
const valid = computed(() => (!asksAddress.value || !!street1.value.trim() && !!city.value.trim() && !!country.value && !!postcode.value.trim()) &&
  (!asksName.value || !!name.value.trim()) && (!asksEmail.value || validEmail.value) && (!asksPhone.value || /\d/.test(phone.value)));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function data() {
  return {
    _: 'paymentRequestedInfo',
    shipping_address: asksAddress.value ? {
      _: 'postAddress',
      street_line1: street1.value,
      street_line2: street2.value,
      city: city.value,
      state: state.value,
      country_iso2: country.value,
      post_code: postcode.value
    } : undefined,
    name: asksName.value ? name.value : undefined,
    email: asksEmail.value ? email.value : undefined,
    phone: asksPhone.value ? phone.value : undefined,
    save: save.value
  };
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

onMounted(() => {
  const field = props.popupProps.focus;
  if(field) document.querySelector(`[data-payment-field="${field}"]`)?.focus();
});

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="payment-shipping-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()") ×
    h2 {{ t('PaymentShippingInfo') }}
  form(:class="styles.form" @submit.prevent="submit")
    section(v-if="asksAddress" :class="styles.section")
      h3 {{ t('PaymentShippingAddress') }}
      label(:class="styles.field")
        span {{ t('PaymentShippingAddress1Placeholder') }}
        input(v-model="street1" maxlength="64" required)
      label(:class="styles.field")
        span {{ t('PaymentShippingAddress2Placeholder') }}
        input(v-model="street2" maxlength="64")
      div(:class="styles.row")
        label(:class="styles.field")
          span {{ t('PaymentShippingCityPlaceholder') }}
          input(v-model="city" maxlength="64" required)
        label(:class="styles.field")
          span {{ t('PaymentShippingStatePlaceholder') }}
          input(v-model="state" maxlength="64")
      div(:class="styles.row")
        label(:class="styles.field")
          span {{ t('Country') }}
          select(v-model="country" required)
            option(value="") {{ t('ChooseCountry') }}
            option(v-for="item in countries" :key="item.iso2" :value="item.iso2") {{ item.name || item.default_name }}
        label(:class="styles.field")
          span {{ t('PaymentShippingZipPlaceholder') }}
          input(v-model="postcode" inputmode="numeric" required)
    section(:class="styles.section")
      h3 {{ t('PaymentShippingReceiver') }}
      label(v-if="asksName" :class="styles.field")
        span {{ t('PaymentShippingName') }}
        input(v-model="name" data-payment-field="name" maxlength="256" required)
      label(v-if="asksEmail" :class="styles.field")
        span {{ t('PaymentShippingEmailPlaceholder') }}
        input(v-model="email" data-payment-field="email" type="email" autocomplete="email" required)
      label(v-if="asksPhone" :class="styles.field")
        span {{ t('PaymentCheckoutPhoneNumber') }}
        input(v-model="phone" data-payment-field="phone" type="tel" autocomplete="tel" required)
    label(:class="styles.checkbox")
      input(v-model="save" type="checkbox")
      span {{ t('PaymentShippingSave') }}
    p(v-if="error" :class="styles.error") {{ t(error) }}
    button.btn-primary(type="submit" :disabled="!valid || submitting") {{ t(submitting ? 'PleaseWait' : 'PaymentInfo.Done') }}
</template>
