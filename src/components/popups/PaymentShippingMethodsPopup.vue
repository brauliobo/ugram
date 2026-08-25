<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import accumulate from '@helpers/array/accumulate';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './paymentShippingMethodsPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const options = computed(() => props.popupProps.requestedInfo?.shipping_options || []);
const selectedId = ref(props.popupProps.shippingOption?.id || options.value[0]?.id);
const currency = computed(() => props.popupProps.paymentForm?.invoice?.currency || '');

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function price(option) {
  return paymentsWrapCurrencyAmount(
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

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="payment-shipping-methods-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t('PaymentShippingMethod') }}
  section(:class="styles.section")
    h3 {{ t('PaymentCheckoutShippingMethod') }}
    fieldset(:class="styles.options")
      legend.visually-hidden {{ t('PaymentCheckoutShippingMethod') }}
      label(v-for="option in options" :key="option.id" :class="styles.option")
        input(type="radio" name="shipping-method" :value="option.id" v-model="selectedId")
        span(:class="styles.radio" aria-hidden="true")
        span(:class="styles.details")
          strong {{ option.title }}
          small {{ price(option) }}
  footer(:class="styles.footer")
    button.btn-primary(type="button" :disabled="!selectedId" @click="finish") {{ t('PaymentInfo.Done') }}
</template>
