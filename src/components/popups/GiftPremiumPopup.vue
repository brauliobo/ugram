<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import styles from './giftPremiumPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const selected = ref(0);
const peerTitle = ref('');
const options = computed(() => props.popupProps.giftOptions || []);
const selectedOption = computed(() => options.value[selected.value] || options.value[0]);
const shortest = computed(() => options.value.slice().sort((a, b) => a.months - b.months)[0]);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function amount(option) {
  return paymentsWrapCurrencyAmount(option.amount, option.currency, false, true, true);
}

function monthly(option) {
  return paymentsWrapCurrencyAmount(+option.amount / option.months, option.currency, false, true, true);
}

function discount(option) {
  if(!shortest.value || option === shortest.value) return 0;
  const full = +shortest.value.amount * option.months / shortest.value.months;
  return Math.round((1 - +option.amount / full) * 100);
}

async function gift() {
  if(selectedOption.value) await props.popupProps.onGift?.(selectedOption.value);
}

getPeerTitle({managers: props.controller.managers, peerId: props.popupProps.peerId, plainText: true, useManagers: true}).then((title) => {
  peerTitle.value = title;
});

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="gift-premium-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()") ×
    h2 {{ t('GiftTelegramPremiumTitle') }}
  p(:class="styles.subtitle") {{ t('GiftTelegramPremiumDescription', [peerTitle]) }}
  form(:class="styles.options" @submit.prevent="gift")
    label(v-for="(option, index) in options" :key="`${option.months}-${option.amount}`" :class="styles.option")
      input(v-model="selected" type="radio" name="gift-months" :value="index")
      span(:class="styles.details")
        strong {{ t(option.months % 12 ? 'Months' : 'Years', [option.months % 12 ? option.months : option.months / 12]) }}
        small {{ t('PricePerMonth', [monthly(option)]) }}
      span(v-if="discount(option)" :class="styles.discount") -{{ discount(option) }}%
      span(:class="styles.amount") {{ amount(option) }}
    button.btn-primary(type="submit" :disabled="!selectedOption") {{ t('GiftSubscriptionFor', [selectedOption ? amount(selectedOption) : '']) }}
</template>
