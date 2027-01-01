<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import {formatSystemDateTimestamp, formatSystemTimeTimestamp} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const now = ref(Math.floor(Date.now() / 1000));
let timer;
const preview = computed(() => backend.model.gift.upgradePreviewDetails(props.popupProps.preview));
const prices = computed(() => preview.value.prices);
const nextPrices = computed(() => preview.value.nextPrices);
const minPrice = computed(() => Math.min(...prices.value.map(price => Number(price.upgradeStars)), 0));
const maxPrice = computed(() => Math.max(...prices.value.map(price => Number(price.upgradeStars)), 0));
const currentIndex = computed(() => {
  for(let index = nextPrices.value.length - 1; index >= 0; index--) {
    if(nextPrices.value[index].date <= now.value) return index;
  }
  return 0;
});
const currentPrice = computed(() => nextPrices.value[currentIndex.value] || prices.value[0] || {upgradeStars: 0});
const futurePrices = computed(() => prices.value.slice(currentIndex.value));
const progress = computed(() => {
  if(maxPrice.value <= minPrice.value) return 100;
  const value = Number(currentPrice.value.upgradeStars);
  return Math.max(0, Math.min(100, (value - minPrice.value) * 100 / (maxPrice.value - minPrice.value)));
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function dateText(unix) {
  return formatSystemDateTimestamp(unix, {day: 'numeric', month: 'short'});
}

function timeText(unix) {
  return formatSystemTimeTimestamp(unix);
}

onMounted(() => {
  timer = window.setInterval(() => now.value = Math.floor(Date.now() / 1000), 1000);
});

onBeforeUnmount(() => {
  if(timer) window.clearInterval(timer);
  i18n.dispose?.();
});
</script>

<template lang="pug">
PopupLayout.upgrade-price-popup(
  :scrollable="false"
  gap="none"
  data-testid="star-gift-upgrade-price-popup-content"
)
  template(#header="")
    Stack.upgrade-price-header(direction="row" align="center")
      Button(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
  Stack.upgrade-price-content(direction="column" gap="md")
    .upgrade-price-progress
      .upgrade-price-progress-bar(:style="{width: progress + '%'}")
      strong.upgrade-price-progress-value {{ numberThousandSplitterForStars(currentPrice.upgradeStars) }}
    h2.upgrade-price-title {{ t('StarGiftUpgradePriceTitle') }}
    p.upgrade-price-subtitle {{ t('StarGiftUpgradePriceSubtitle') }}
    Section.upgrade-price-table(variant="subtle" :padded="false" gap="none")
      Row(
        v-for="price in futurePrices"
        :key="price.date"
        compact
        bordered
        :title="`${timeText(price.date)}, ${dateText(price.date)}`"
        :value="numberThousandSplitterForStars(price.upgradeStars)"
      )
    p.upgrade-price-about {{ t('StarGiftUpgradePriceAbout') }}
  template(#footer="")
    Stack.upgrade-price-footer(direction="row" full-width)
      Button(
        variant="primary"
        size="lg"
        full-width
        @click="props.controller.requestClose()"
      ) {{ t('StarGiftUpgradePriceUnderstood') }}
</template>

<style scoped>
.upgrade-price-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding-top: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
  background: var(--surface-color);
}

.upgrade-price-header {
  padding: 0 var(--ds-space-2);
}

.upgrade-price-content {
  max-height: calc(100vh - var(--ds-size-192));
  overflow-y: auto;
  padding: var(--ds-space-4);
}

.upgrade-price-progress {
  position: relative;
  height: var(--ds-space-12);
  overflow: hidden;
  border-radius: var(--ds-radius-pill);
  background: var(--secondary-bg-color);
}

.upgrade-price-progress-bar {
  height: 100%;
  border-radius: inherit;
  background: var(--primary-color);
  transition: width var(--ds-duration-md) ease-out;
}

.upgrade-price-progress-value {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: var(--ds-color-white);
  font-size: var(--ds-text-xl-lg);
}

.upgrade-price-title {
  margin: var(--ds-space-2) 0 0;
  font-size: var(--ds-text-3xl);
  text-align: center;
}

.upgrade-price-subtitle,
.upgrade-price-about {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-ratio-normal);
  text-align: center;
  text-wrap: balance;
}

.upgrade-price-about {
  font-size: var(--ds-text-md);
}

.upgrade-price-table {
  margin-top: var(--ds-space-2);
}

.upgrade-price-footer {
  padding: var(--ds-space-4);
}
</style>
