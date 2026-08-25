<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import {formatFullSentTime} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import styles from './starGiftValuePopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift?.raw || {});
const value = computed(() => props.popupProps.value || {});
const title = computed(() => gift.value.title || i18n.t('StarGift'));
const stickerLabel = computed(() => title.value.slice(0, 2).toUpperCase());
const valueText = computed(() => currency(value.value.value, value.value.currency));
const resaleUrl = computed(() => value.value.fragment_listed_url || '');
const listedCount = computed(() => value.value.listed_count || 0);
const fragmentListedCount = computed(() => value.value.fragment_listed_count || 0);

const rows = computed(() => {
  languageVersion.value;
  const current = value.value;
  const result = [];
  if(current.initial_sale_date) result.push({label: t('StarGiftInitialSale'), value: formatFullSentTime(current.initial_sale_date)});
  result.push({
    label: t('StarGiftInitialPrice'),
    value: `${numberThousandSplitterForStars(current.initial_sale_stars)} · ${currency(current.initial_sale_price, current.currency)}`
  });
  if(current.last_sale_date) result.push({label: t('StarGiftLastSale'), value: formatFullSentTime(current.last_sale_date)});
  if(current.last_sale_price) {
    const initial = Number(current.initial_sale_price) || 1;
    const diff = Math.round((Number(current.last_sale_price) - initial) * 100 / initial);
    result.push({label: t('StarGiftLastPrice'), value: currency(current.last_sale_price, current.currency), suffix: `${diff > 0 ? '+' : ''}${diff}%`});
  }
  if(current.floor_price) result.push({label: t('StarGiftMinimumPrice'), value: currency(current.floor_price, current.currency)});
  if(current.average_price) result.push({label: t('StarGiftAveragePrice'), value: currency(current.average_price, current.currency)});
  return result;
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function currency(amount, currencyCode) {
  if(amount === undefined || amount === null) return '';
  return paymentsWrapCurrencyAmount(amount, currencyCode, undefined, undefined, true);
}

async function openFragment() {
  if(resaleUrl.value) await safeWindowOpen(resaleUrl.value);
}

async function openTelegram() {
  await props.controller.openTelegramResale();
}

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
const nextIcon = getIconContent('next');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="star-gift-value-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.sticker" aria-hidden="true") {{ stickerLabel }}
  h2(:class="styles.value") {{ valueText }}
  p(:class="styles.about") {{ t(value.pFlags?.value_is_average ? 'StarGiftValueAboutAverage' : value.pFlags?.last_sale_on_fragment ? 'StarGiftValueAboutLastFragment' : 'StarGiftValueAboutLastTelegram', [title]) }}
  dl(:class="styles.table")
    div(v-for="row in rows" :key="row.label" :class="styles.row")
      dt {{ row.label }}
      dd
        span {{ row.value }}
        button(v-if="row.suffix" type="button" :class="styles.badge" :aria-label="row.suffix") {{ row.suffix }}
  div(:class="styles.footer")
    button(v-if="listedCount" type="button" :class="styles.action" @click="openTelegram")
      span {{ t('StarGiftViewResaleTelegram', [listedCount]) }}
      span.tgico(aria-hidden="true") {{ nextIcon }}
    button(v-if="fragmentListedCount" type="button" :class="styles.action" @click="openFragment")
      span {{ t('StarGiftViewResaleFragment', [fragmentListedCount]) }}
      span.tgico(aria-hidden="true") {{ nextIcon }}
</template>
