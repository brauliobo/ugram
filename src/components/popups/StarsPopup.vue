<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const expanded = ref(false);
const options = computed(() => props.popupProps.options || []);
const visibleOptions = computed(() => expanded.value ? options.value : options.value.filter((option) => !option.pFlags?.extended).slice(0, 6));
const balance = computed(() => props.popupProps.balance || 0);
const needed = computed(() => props.popupProps.itemPrice ? Math.max(0, Number(props.popupProps.itemPrice) - Number(balance.value)) : 0);
const titleKey = computed(() => props.popupProps.giftPeerId ? 'GiftStarsTitle' : needed.value ? 'StarsNeededTitle' : props.popupProps.ton ? 'GramBalance' : 'TelegramStars');
const subtitleKey = computed(() => needed.value ? props.popupProps.ton ? 'TonNeededText' : 'StarsNeededText' : props.popupProps.purpose ? `Stars.TopUp.Reaction` : 'TelegramStarsInfo');

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function choose(option) {
  props.popupProps.onTopUp?.(option);
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.stars-popup(
  :scrollable="false"
  gap="md"
  data-testid="stars-popup-content"
)
  template(#header="")
    DsStack(direction="row" justify="end" full-width)
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
  DsStack(direction="column" align="center" gap="md" full-width)
    .stars-popup-illustration(aria-hidden="true") ⭐
    h2.stars-popup-title {{ t(titleKey, needed ? [numberThousandSplitterForStars(needed)] : undefined) }}
    p.stars-popup-subtitle {{ t(subtitleKey) }}
    DsSection.stars-popup-balance(variant="subtle" :padded="false" gap="none")
      DsRow(compact :title="t('StarsBalance')" :value="`${numberThousandSplitterForStars(balance)} ★`")
    DsStack.stars-popup-loading(v-if="props.popupProps.loading" align="center" justify="center" role="status") {{ t('Loading') }}
    DsSection.stars-popup-section(v-else="" variant="plain" :padded="false" :title="t('StarsTopUp')" gap="sm")
      DsGrid(:columns="2" gap="sm")
        button.stars-popup-option(
          v-for="option in visibleOptions"
          :key="String(option.stars)"
          type="button"
          @click="choose(option)"
        )
          strong +{{ numberThousandSplitterForStars(option.stars) }} ★
          small.stars-popup-option-price {{ formatCurrencyPlain(option.amount, option.currency) }}
      DsButton(
        v-if="visibleOptions.length < options.length"
        variant="ghost"
        full-width
        @click="expanded = !expanded"
      ) {{ t(expanded ? 'ShowLess' : 'ShowMoreOptions') }}
</template>

<style scoped>
.stars-popup {
  width: min(var(--ds-size-520), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
  text-align: center;
}

.stars-popup-illustration {
  display: grid;
  place-items: center;
  width: var(--ds-size-112);
  height: var(--ds-size-112);
  border-radius: var(--ds-radius-round);
  background: var(--ds-surface-subtle);
  font-size: var(--ds-text-7xl);
}

.stars-popup-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.stars-popup-subtitle {
  margin: 0 auto;
  max-width: var(--ds-size-384);
  color: var(--secondary-text-color);
  line-height: 1.45;
}

.stars-popup-balance {
  text-align: start;
}

.stars-popup-section {
  text-align: start;
}

.stars-popup-option {
  display: grid;
  gap: var(--ds-space-1);
  place-items: center;
  min-height: var(--ds-space-16);
  padding: var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-lg);
  background: var(--ds-surface-subtle);
  color: var(--primary-text-color);
  cursor: pointer;
}

.stars-popup-option:hover {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}

.stars-popup-option-price {
  color: var(--secondary-text-color);
}

.stars-popup-loading {
  min-height: var(--ds-size-160);
  color: var(--secondary-text-color);
}
</style>
