<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter, toPlainText} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import {formatFullSentTime} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift?.raw || {});
const value = computed(() => props.popupProps.value || {});
const title = computed(() => gift.value.title || i18n.t('StarGift'));
const valueText = computed(() => currency(value.value.value, value.value.currency));
const resaleUrl = computed(() => value.value.fragment_listed_url || '');
const listedCount = computed(() => value.value.listed_count || 0);
const fragmentListedCount = computed(() => value.value.fragment_listed_count || 0);

const rows = computed(() => {
  languageVersion.value;
  const current = value.value;
  const result = [];
  if(current.initial_sale_date) result.push({label: t('StarGiftInitialSale'), value: toPlainText(formatFullSentTime(current.initial_sale_date))});
  result.push({
    label: t('StarGiftInitialPrice'),
    value: `${numberThousandSplitterForStars(current.initial_sale_stars)} · ${currency(current.initial_sale_price, current.currency)}`
  });
  if(current.last_sale_date) result.push({label: t('StarGiftLastSale'), value: toPlainText(formatFullSentTime(current.last_sale_date))});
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
  return formatCurrencyPlain(amount, currencyCode);
}

async function openFragment() {
  if(resaleUrl.value) await safeWindowOpen(resaleUrl.value);
}

async function openTelegram() {
  await props.controller.openTelegramResale();
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.gift-value-popup(
  :scrollable="false"
  gap="md"
  data-testid="star-gift-value-popup-content"
)
  template(#header="")
    DsStack.gift-value-header(direction="row" align="center")
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
  DsStack(direction="column" align="center" gap="md" full-width)
    StarGiftSticker.gift-value-sticker(:gift="props.popupProps.gift" :size="108" :show-backdrop="true")
    h2.gift-value-pill {{ valueText }}
    p.gift-value-about {{ t(value.pFlags?.value_is_average ? 'StarGiftValueAboutAverage' : value.pFlags?.last_sale_on_fragment ? 'StarGiftValueAboutLastFragment' : 'StarGiftValueAboutLastTelegram', [title]) }}
    DsSection.gift-value-table(variant="subtle" :padded="false" gap="none")
      DsRow(
        v-for="row in rows"
        :key="row.label"
        compact
        bordered
        :title="row.label"
      )
        template(#trailing="")
          span.gift-value-cell {{ row.value }}
          button.gift-value-badge(v-if="row.suffix" type="button" :aria-label="row.suffix") {{ row.suffix }}
  template(#footer="")
    DsStack.gift-value-footer(v-if="listedCount || fragmentListedCount" direction="column" gap="xs" full-width)
      DsRow.gift-value-action(
        v-if="listedCount"
        clickable
        :title="t('StarGiftViewResaleTelegram', [listedCount])"
        @click="openTelegram"
      )
        template(#trailing="")
          DsIcon(name="next" size="md" accent)
      DsRow.gift-value-action(
        v-if="fragmentListedCount"
        clickable
        :title="t('StarGiftViewResaleFragment', [fragmentListedCount])"
        @click="openFragment"
      )
        template(#trailing="")
          DsIcon(name="next" size="md" accent)
</template>

<style scoped>
.gift-value-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding-top: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
  text-align: center;
}

.gift-value-header {
  padding: 0 var(--ds-space-2);
}

.gift-value-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  border-radius: var(--ds-radius-round);
  background: linear-gradient(145deg, var(--primary-color), var(--secondary-color));
  color: var(--ds-color-white);
  font-weight: var(--ds-weight-bold);
}

.gift-value-pill {
  width: fit-content;
  margin: 0;
  padding: var(--ds-space-2) var(--ds-space-4);
  border-radius: var(--ds-radius-pill);
  background: var(--primary-color);
  color: var(--ds-color-white);
  font-size: var(--ds-text-3xl);
  font-weight: var(--ds-weight-semibold);
}

.gift-value-about {
  margin: 0;
  padding: 0 var(--ds-space-4);
  color: var(--text-color);
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-ratio-normal);
  text-wrap: balance;
}

.gift-value-table {
  width: calc(100% - var(--ds-space-8));
  margin: var(--ds-space-2) var(--ds-space-4) 0;
  text-align: start;
}

.gift-value-cell {
  font-weight: var(--ds-weight-medium);
}

.gift-value-badge {
  padding: var(--ds-space-1) var(--ds-space-2);
  border: 0;
  border-radius: var(--ds-radius-md);
  background: var(--ds-hover-surface);
  color: var(--primary-color);
  cursor: pointer;
}

.gift-value-footer {
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4);
}

.gift-value-action {
  color: var(--primary-color);
}
</style>
