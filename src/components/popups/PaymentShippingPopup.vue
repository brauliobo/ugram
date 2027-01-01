<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import I18n from '@lib/langPack';
import matchEmail from '@lib/richTextProcessor/matchEmail';
import Button from '@/vue/common/buttons/Button.vue';
import Grid from '@/vue/common/layout/Grid.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Select from '@/vue/common/inputs/Select.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const invoice = computed(() => props.popupProps.paymentForm.invoice);
const saved = computed(() => props.popupProps.savedInfo || backend.model.payment.requestedInfoDetails(backend.model.payment.formDetails(props.popupProps.paymentForm).savedInfo));
const countries = computed(() => (I18n.countriesList || []).filter((item) => !backend.model.auth.isCountryHidden(item)));
const countryOptions = computed(() => countries.value.map((item) => ({
  value: item.iso2,
  label: backend.model.auth.countryLabel(item)
})));
const name = ref(saved.value?.name || '');
const email = ref(saved.value?.email || '');
const phone = ref(saved.value?.phone || '');
const street1 = ref(saved.value?.shippingAddress?.streetLine1 || '');
const street2 = ref(saved.value?.shippingAddress?.streetLine2 || '');
const city = ref(saved.value?.shippingAddress?.city || '');
const state = ref(saved.value?.shippingAddress?.state || '');
const country = ref(saved.value?.shippingAddress?.countryIso2 || '');
const postcode = ref(saved.value?.shippingAddress?.postCode || '');
const save = ref(true);
const restoring = ref(false);
const noSavedInfo = ref(false);
const submitting = ref(false);
const error = ref();
const nameInput = ref();
const emailInput = ref();
const phoneInput = ref();

const asksAddress = computed(() => backend.model.payment.isShippingAddressRequested(invoice.value));
const asksName = computed(() => backend.model.payment.isNameRequested(invoice.value));
const asksEmail = computed(() => backend.model.payment.isEmailRequested(invoice.value));
const asksPhone = computed(() => backend.model.payment.isPhoneRequested(invoice.value));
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

async function restore() {
  if(restoring.value) return;
  restoring.value = true;
  error.value = undefined;
  try {
    const saved = backend.model.payment.requestedInfoDetails(await backend.payments.getSavedOrderInfo());
    if(!saved) {
      noSavedInfo.value = true;
      return;
    }
    if(asksName.value && saved.name) name.value = saved.name;
    if(asksEmail.value && saved.email) email.value = saved.email;
    if(asksPhone.value && saved.phone) phone.value = saved.phone;
    const address = saved.shippingAddress;
    if(asksAddress.value && address) {
      street1.value = address.streetLine1;
      street2.value = address.streetLine2;
      city.value = address.city;
      state.value = address.state;
      country.value = address.countryIso2;
      postcode.value = address.postCode;
    }
  } catch{
    error.value = 'Error.AnError';
  } finally {
    restoring.value = false;
  }
}


function data() {
  return {
    ...backend.model.input.paymentRequestedInfo({
      shippingAddress: asksAddress.value ? {
        streetLine1: street1.value,
        streetLine2: street2.value,
        city: city.value,
        state: state.value,
        countryIso2: country.value,
        postCode: postcode.value
      } : undefined,
      name: asksName.value ? name.value : undefined,
      email: asksEmail.value ? email.value : undefined,
      phone: asksPhone.value ? phone.value : undefined
    }),
    save: save.value
  };
}

async function submit() {
  if(!valid.value || restoring.value || submitting.value) return;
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
  const focusTargets = {name: nameInput, email: emailInput, phone: phoneInput};
  if(field) focusTargets[field]?.value?.focus();
});

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.payment-shipping-popup(gap="md" data-testid="payment-shipping-popup-content")
  template(#header="")
    Stack(direction="row" align="center" gap="md")
      button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        Icon(name="close" size="lg")
      h2.payment-shipping-title {{ t('PaymentShippingInfo') }}
  form.payment-shipping-form(@submit.prevent="submit")
    StateBlock(v-if="noSavedInfo" kind="empty" compact :message="t('PaymentNoSavedInfo')")
    Button(v-else type="button" variant="ghost" :loading="restoring" :disabled="submitting || restoring" @click="restore") {{ t('PaymentUseSavedInfo') }}
    Section(v-if="asksAddress" variant="subtle" :title="t('PaymentShippingAddress')" gap="md")
      TextField(v-model="street1" :label="t('PaymentShippingAddress1Placeholder')" maxlength="64" required)
      TextField(v-model="street2" :label="t('PaymentShippingAddress2Placeholder')" maxlength="64")
      Grid(:columns="2" gap="md")
        TextField(v-model="city" :label="t('PaymentShippingCityPlaceholder')" maxlength="64" required)
        TextField(v-model="state" :label="t('PaymentShippingStatePlaceholder')" maxlength="64")
      Grid(:columns="2" gap="md")
        Stack(gap="xs")
          span.payment-shipping-label {{ t('Country') }}
          Select(
            :model-value="country"
            :options="countryOptions"
            :placeholder="t('ChooseCountry')"
            :aria-label="t('Country')"
            full-width
            @update:model-value="country = $event"
          )
        TextField(v-model="postcode" :label="t('PaymentShippingZipPlaceholder')" inputmode="numeric" required)
    Section(variant="subtle" :title="t('PaymentShippingReceiver')" gap="md")
      TextField(v-if="asksName" ref="nameInput" v-model="name" :label="t('PaymentShippingName')" data-payment-field="name" maxlength="256" required)
      TextField(v-if="asksEmail" ref="emailInput" v-model="email" :label="t('PaymentShippingEmailPlaceholder')" data-payment-field="email" type="email" autocomplete="email" required)
      TextField(v-if="asksPhone" ref="phoneInput" v-model="phone" :label="t('PaymentCheckoutPhoneNumber')" data-payment-field="phone" type="tel" autocomplete="tel" required)
    Checkbox(
      v-model="save"
      :label="t('PaymentShippingSave')"
    )
    StateBlock(v-if="error" kind="error" compact :message="t(error)")
    Button(
      variant="primary"
      size="lg"
      type="submit"
      full-width
      :disabled="!valid || restoring || submitting"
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

.payment-shipping-label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-tight);
}
</style>
