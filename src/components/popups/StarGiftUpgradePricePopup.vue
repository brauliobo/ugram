<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import styles from './starGiftUpgradePricePopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const now = ref(Math.floor(Date.now() / 1000));
let timer;
const preview = computed(() => props.popupProps.preview || {prices: [], next_prices: []});
const prices = computed(() => preview.value.prices || []);
const nextPrices = computed(() => preview.value.next_prices || []);
const minPrice = computed(() => Math.min(...prices.value.map(price => Number(price.upgrade_stars)), 0));
const maxPrice = computed(() => Math.max(...prices.value.map(price => Number(price.upgrade_stars)), 0));
const currentIndex = computed(() => {
  for(let index = nextPrices.value.length - 1; index >= 0; index--) {
    if(nextPrices.value[index].date <= now.value) return index;
  }
  return 0;
});
const currentPrice = computed(() => nextPrices.value[currentIndex.value] || prices.value[0] || {upgrade_stars: 0});
const futurePrices = computed(() => prices.value.slice(currentIndex.value));
const progress = computed(() => {
  if(maxPrice.value <= minPrice.value) return 100;
  const value = Number(currentPrice.value.upgrade_stars);
  return Math.max(0, Math.min(100, (value - minPrice.value) * 100 / (maxPrice.value - minPrice.value)));
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function dateText(unix) {
  return new Intl.DateTimeFormat(undefined, {day: 'numeric', month: 'short'}).format(new Date(unix * 1000));
}

function timeText(unix) {
  return new Intl.DateTimeFormat(undefined, {hour: '2-digit', minute: '2-digit'}).format(new Date(unix * 1000));
}

onMounted(() => {
  timer = window.setInterval(() => now.value = Math.floor(Date.now() / 1000), 1000);
});

onBeforeUnmount(() => {
  if(timer) window.clearInterval(timer);
  i18n.dispose?.();
});

const closeIcon = getIconContent('close');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="star-gift-upgrade-price-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.content")
    div(:class="styles.progress")
      div(:class="styles.progressBar" :style="{width: progress + '%'}")
      strong(:class="styles.progressValue") {{ numberThousandSplitterForStars(currentPrice.upgrade_stars) }}
    h2(:class="styles.title") {{ t('StarGiftUpgradePriceTitle') }}
    p(:class="styles.subtitle") {{ t('StarGiftUpgradePriceSubtitle') }}
    dl(:class="styles.table")
      div(v-for="price in futurePrices" :key="price.date" :class="styles.row")
        dt {{ timeText(price.date) }}, {{ dateText(price.date) }}
        dd {{ numberThousandSplitterForStars(price.upgrade_stars) }}
    p(:class="styles.about") {{ t('StarGiftUpgradePriceAbout') }}
  footer(:class="styles.footer")
    button.btn-primary(type="button" @click="props.controller.requestClose()") {{ t('StarGiftUpgradePriceUnderstood') }}
</template>
