<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import backend from '@backend';
import accumulate from '@helpers/array/accumulate';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Radio from '@/vue/common/inputs/Radio.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const options = computed(() => backend.model.payment.validatedInfoDetails(props.popupProps.requestedInfo)?.shippingOptions || []);
const selectedId = ref(props.popupProps.shippingOption?.id || options.value[0]?.id);
const currency = computed(() => props.popupProps.paymentForm?.invoice?.currency || '');

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function price(option) {
  return formatCurrencyPlain(
    accumulate(option.prices.map(({amount}) => +amount), 0),
    currency.value
  );
}

function finish() {
  const selected = options.value.find((option) => option.id === selectedId.value);
  if(!selected) return;
  props.controller.dispatchEvent('finish', selected);
  props.controller.hide();
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.shipping-methods-popup(gap="md" data-testid="payment-shipping-methods-popup-content")
  template(#header="")
    Stack(direction="row" align="center" gap="md")
      button.btn-icon.shipping-methods-close(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        Icon(name="close" size="lg")
      h2.shipping-methods-title {{ t('PaymentShippingMethod') }}
  Section(variant="plain" :padded="false" :title="t('PaymentCheckoutShippingMethod')")
    fieldset.shipping-methods-options
      legend.visually-hidden {{ t('PaymentCheckoutShippingMethod') }}
      Radio.shipping-methods-option(
        v-for="option in options"
        :key="option.id"
        name="shipping-method"
        :value="option.id"
        v-model="selectedId"
      )
        span.shipping-methods-details
          strong {{ option.title }}
          small {{ price(option) }}
  template(#footer="")
    Button.shipping-methods-done(variant="primary" :disabled="!selectedId" @click="finish") {{ t('PaymentInfo.Done') }}
</template>

<style scoped>
.shipping-methods-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-4);
}

.shipping-methods-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.shipping-methods-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.shipping-methods-options {
  display: grid;
  gap: var(--ds-space-2);
  margin: 0;
  padding: 0;
  border: 0;
}

.shipping-methods-option {
  min-height: var(--ds-space-16);
  padding: var(--ds-space-3) var(--ds-space-4);
  border-radius: var(--ds-radius-lg);
  background: var(--secondary-bg-color);
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.shipping-methods-option:hover {
  background: var(--ds-hover-surface);
}

.shipping-methods-details {
  display: grid;
  gap: var(--ds-space-1);
  min-width: 0;
}

.shipping-methods-details strong,
.shipping-methods-details small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shipping-methods-details small {
  color: var(--secondary-text-color);
}

.shipping-methods-done {
  min-width: var(--ds-size-112);
}
</style>

<style lang="scss">
.popup-payment-shipping-methods {
  .popup-container {
    min-height: auto;
  }

  .row {
    margin-top: 0 !important;
  }
}
</style>
