<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import I18n from '@lib/langPack';
import matchEmail from '@lib/richTextProcessor/matchEmail';
import DsButton from '@/vue/common/DsButton.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const invoice = computed(() => props.popupProps.paymentForm?.invoice || {});
const saved = computed(() => props.popupProps.paymentForm?.saved_info || {});
const countries = computed(() => (I18n.countriesList || []).filter((item) => !item.pFlags?.hidden));
const countryOptions = computed(() => countries.value.map((item) => ({
  value: item.iso2,
  label: item.name || item.default_name
})));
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
DsPopupLayout.payment-shipping-popup(gap="md" data-testid="payment-shipping-popup-content")
  template(#header="")
    DsStack(direction="row" align="center" gap="md")
      button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
      h2.payment-shipping-title {{ t('PaymentShippingInfo') }}
  form.payment-shipping-form(@submit.prevent="submit")
    DsSection(v-if="asksAddress" variant="subtle" :title="t('PaymentShippingAddress')" gap="md")
      label.payment-shipping-field
        span {{ t('PaymentShippingAddress1Placeholder') }}
        input(v-model="street1" maxlength="64" required)
      label.payment-shipping-field
        span {{ t('PaymentShippingAddress2Placeholder') }}
        input(v-model="street2" maxlength="64")
      DsGrid(:columns="2" gap="md")
        label.payment-shipping-field
          span {{ t('PaymentShippingCityPlaceholder') }}
          input(v-model="city" maxlength="64" required)
        label.payment-shipping-field
          span {{ t('PaymentShippingStatePlaceholder') }}
          input(v-model="state" maxlength="64")
      DsGrid(:columns="2" gap="md")
        label.payment-shipping-field
          span {{ t('Country') }}
          StandardSelect(
            :model-value="country"
            :options="countryOptions"
            :placeholder="t('ChooseCountry')"
            :aria-label="t('Country')"
            full-width
            @update:model-value="country = $event"
          )
        label.payment-shipping-field
          span {{ t('PaymentShippingZipPlaceholder') }}
          input(v-model="postcode" inputmode="numeric" required)
    DsSection(variant="subtle" :title="t('PaymentShippingReceiver')" gap="md")
      label.payment-shipping-field(v-if="asksName")
        span {{ t('PaymentShippingName') }}
        input(v-model="name" data-payment-field="name" maxlength="256" required)
      label.payment-shipping-field(v-if="asksEmail")
        span {{ t('PaymentShippingEmailPlaceholder') }}
        input(v-model="email" data-payment-field="email" type="email" autocomplete="email" required)
      label.payment-shipping-field(v-if="asksPhone")
        span {{ t('PaymentCheckoutPhoneNumber') }}
        input(v-model="phone" data-payment-field="phone" type="tel" autocomplete="tel" required)
    StandardCheckbox(
      v-model="save"
      :label="t('PaymentShippingSave')"
    )
    p.payment-shipping-error(v-if="error") {{ t(error) }}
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
.payment-shipping-popup {
  width: min(var(--ds-size-520), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-5);
}

.payment-shipping-title {
  margin: 0;
}

.payment-shipping-form {
  display: grid;
  gap: var(--ds-space-4);
  margin-top: var(--ds-space-1);
}

.payment-shipping-field {
  display: grid;
  gap: var(--ds-space-1-5);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-lg);
}

.payment-shipping-field input {
  width: 100%;
  min-height: var(--ds-space-11);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border: var(--ds-border-width-hairline) solid var(--border-color, var(--ds-white-14));
  border-radius: var(--ds-radius-md-lg);
  background: var(--primary-bg-color);
  color: var(--text-color);
  font: inherit;
  box-sizing: border-box;
}

.payment-shipping-error {
  margin: 0;
  color: var(--danger-color);
}
</style>
