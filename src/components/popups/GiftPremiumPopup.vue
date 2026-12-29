<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardRadio from '@/vue/common/StandardRadio.vue';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';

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
DsPopupLayout.gift-premium-popup(
  :scrollable="false"
  gap="md"
  data-testid="gift-premium-popup-content"
)
  template(#header="")
    DsStack(direction="row" align="center" gap="sm")
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      h2.gift-premium-title {{ t('GiftTelegramPremiumTitle') }}
  p.gift-premium-subtitle {{ t('GiftTelegramPremiumDescription', [peerTitle]) }}
  form.gift-premium-options(@submit.prevent="gift")
    StandardRadio.gift-premium-option(
      v-for="(option, index) in options"
      :key="`${option.months}-${option.amount}`"
      v-model="selected"
      name="gift-months"
      :value="index"
    )
      DsStack.gift-premium-details(direction="column" gap="xs")
        strong {{ t(option.months % 12 ? 'Months' : 'Years', [option.months % 12 ? option.months : option.months / 12]) }}
        small.gift-premium-monthly {{ t('PricePerMonth', [monthly(option)]) }}
      span.gift-premium-discount(v-if="discount(option)") -{{ discount(option) }}%
      span.gift-premium-amount {{ amount(option) }}
    DsButton.gift-premium-submit(
      type="submit"
      variant="primary"
      size="lg"
      full-width
      :disabled="!selectedOption"
    ) {{ t('GiftSubscriptionFor', [selectedOption ? amount(selectedOption) : '']) }}
</template>

<style scoped>
.gift-premium-popup {
  width: min(var(--ds-size-512), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
}

.gift-premium-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.gift-premium-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
}

.gift-premium-options {
  display: grid;
  gap: var(--ds-space-2);
}

.gift-premium-option {
  display: grid;
  grid-template-columns: auto 1fr auto auto;
  align-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-subtle);
  cursor: pointer;
}

.gift-premium-option:hover {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}

.gift-premium-monthly {
  color: var(--secondary-text-color);
}

.gift-premium-discount {
  color: var(--primary-color);
  font-weight: var(--ds-weight-semibold);
}

.gift-premium-amount {
  white-space: nowrap;
  font-weight: var(--ds-weight-medium);
}

.gift-premium-submit {
  margin-top: var(--ds-space-3);
}
</style>
