<script setup>
import {computed, onBeforeUnmount, ref, toRaw} from 'vue';
import tsNow from '@helpers/tsNow';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {formatSystemDateTimestamp, formatSystemTimestamp} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatGiftTon} from '@components/popups/floatingStarsBalance';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const gift = computed(() => props.popupProps.gift || {});
const raw = computed(() => gift.value.raw);
const rawDetails = computed(() => backend.model.gift.details(raw.value));
const saved = computed(() => gift.value.saved);
const isUnique = computed(() => backend.model.gift.isUnique(raw.value));
const isHidden = computed(() => backend.model.gift.isSavedUnsaved(saved.value));
const hasSaved = computed(() => backend.model.gift.isSaved(saved.value));
const modelName = computed(() => gift.value.collectibleAttributes?.model?.name || raw.value?.model?.name || (typeof raw.value?.model === 'string' ? raw.value.model : ''));
const backdropName = computed(() => gift.value.collectibleAttributes?.backdrop?.name || raw.value?.backdrop?.name || (typeof raw.value?.backdrop === 'string' ? raw.value.backdrop : ''));
const confirming = ref(false);
const expired = ref(false);
const canConvert = computed(() => props.popupProps.convertUntil > tsNow(true));
const convertLabel = computed(() => t('StarGiftConvertButton', [+backend.model.gift.savedDetails(saved.value).convertStars]));

async function convert() {
  if(tsNow(true) >= props.popupProps.convertUntil) {
    expired.value = true;
    return;
  }
  await backend.payments.convertGift(toRaw(gift.value.input));
  props.controller.hide();
}

const busy = ref(false);
const failed = ref(false);
const price = computed(() => gift.value.resellOnlyTon ?
  formatGiftTon(gift.value.resellPriceTon) : formatCurrencyPlain(gift.value.resellPriceStars, backend.constants.virtualCurrency));

async function trade(open) {
  if(busy.value) return;
  busy.value = true;
  failed.value = false;
  try {
    await open();
  } catch(_error) {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}

const formattedValue = computed(() => {
  const val = props.popupProps.value;
  if(!val) return '';
  if(typeof val === 'string') return val;
  if(typeof val === 'object' && val.value !== undefined && val.currency) {
    return formatCurrencyPlain(val.value, val.currency);
  }
  return '';
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function statusTitle() {
  if(isUnique.value) return props.popupProps.title || raw.value?.title || '';
  if(rawDetails.value?.availability?.remains === 0) return t('StarGiftUnavailableTitle');
  return gift.value.isIncoming ? t('StarGiftReceivedTitle') : t('StarGiftTitle');
}

function date() {
  return saved.value?.date ? formatSystemDateTimestamp(saved.value.date) : '';
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.gift-info-popup(
  scrollable
  gap="none"
  data-testid="star-gift-info-popup-content"
)
  template(#header="")
    Stack.gift-info-header(direction="column" align="center" gap="xs")
      Button.gift-info-close(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      StarGiftSticker.gift-info-sticker(:gift="gift" :size="104" :show-backdrop="isUnique")
      h2.gift-info-heading {{ statusTitle() }}
      p.gift-info-meta(v-if="date()") {{ date() }}
  Stack.gift-info-body(direction="column" gap="md")
    .gift-info-title(v-if="isUnique") {{ props.popupProps.title }}
    Stack.gift-info-price(v-if="!isUnique && raw?.stars" direction="row" align="center" justify="center" gap="xs")
      Icon(name="star" size="md")
      span {{ numberThousandSplitterForStars(raw.stars) }}
    p.gift-info-meta.is-centered(v-if="isUnique && raw?.num") {{ t('StarGiftCollectibleNum', [raw.num]) }}
    Stack.gift-info-details(direction="column" gap="none")
      Row.gift-info-row(v-if="modelName" compact bordered :title="t('StarGiftModel')" :value="modelName")
      Row.gift-info-row(v-if="backdropName" compact bordered :title="t('StarGiftBackdrop')" :value="backdropName")
      Row.gift-info-row(v-if="formattedValue" compact bordered :title="t('StarGiftValue')" :value="formattedValue")
    p(v-if="expired" role="alert") {{ t('StarGiftExpired') }}
    Stack(v-else-if="canConvert" direction="column" gap="sm")
      Button(v-if="!confirming" variant="secondary" test-id="gift-convert" @click="confirming = true") {{ convertLabel }}
      template(v-else="")
        strong {{ t('StarGiftConvertTitle') }}
        p {{ t('StarGiftConvertConfirm', [formatSystemTimestamp(props.popupProps.convertUntil)]) }}
        Button(:disabled="busy" test-id="gift-convert-confirm" @click="trade(convert)") {{ convertLabel }}
        Button(variant="ghost" :disabled="busy" @click="confirming = false") {{ t('Cancel') }}
    Button(v-if="props.popupProps.onSell" @click="trade(props.popupProps.onSell)" :disabled="busy" test-id="gift-sell") {{ t(props.popupProps.listed ? 'StarGiftChangePrice' : 'StarGiftSellTitlePopup') }}
    Button(v-if="props.popupProps.onBuy" @click="props.popupProps.onBuy()" test-id="gift-buy") {{ t('StarGiftResaleBuy', [price]) }}
    Button(v-if="props.popupProps.onOffer" @click="trade(props.popupProps.onOffer)" :disabled="busy" test-id="gift-offer") {{ t('StarGiftOffer.CreateOffer') }}
    p(v-if="failed" role="alert") {{ t('Error.AnError') }}
    p.gift-info-hint(v-if="isHidden") {{ t('StarGiftHiddenHint') }}
  template(#footer="")
    Stack.gift-info-footer(direction="row" justify="end" gap="sm" wrap full-width)
      Button(v-if="isUnique" variant="secondary" @click="props.popupProps.onShare()") {{ t('ShareFile') }}
      Button(v-if="isUnique" variant="secondary" @click="props.popupProps.onValue()") {{ t('StarGiftValue') }}
      Button(v-if="props.popupProps.canUpgrade" variant="secondary" @click="props.popupProps.onUpgrade()") {{ t('StarGiftStatusUpgrade') }}
      Button(v-if="isUnique && props.popupProps.own" variant="secondary" @click="props.popupProps.onWear()") {{ t('StarGiftWear') }}
      Button(v-if="props.popupProps.canAuction" variant="secondary" @click="props.popupProps.onAuction()") {{ t('StarGiftAuction') }}
      Button(v-if="props.popupProps.canCraft" variant="secondary" @click="props.popupProps.onCraft()") {{ t('StarGiftCraft') }}
      Button(v-if="hasSaved && (props.popupProps.own || props.popupProps.canManage)" variant="secondary" @click="props.popupProps.onHide()") {{ t(isHidden ? 'StarGiftVisibleShowLink' : 'StarGiftVisibleHideLink') }}
      Button(variant="primary" @click="props.controller.requestClose()") {{ t('OK') }}
</template>

<style scoped>
.gift-info-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  border-radius: var(--ds-radius-xl);
  overflow: hidden;
  background: var(--surface-color);
}

.gift-info-header {
  position: relative;
  padding: var(--ds-space-5);
  background: linear-gradient(145deg, var(--ds-color-navy-card), var(--ds-color-teal-dark));
  color: var(--ds-color-white);
  text-align: center;
}

.gift-info-close {
  position: absolute;
  top: var(--ds-space-3);
  left: var(--ds-space-3);
  color: var(--ds-color-white);
}

.gift-info-sticker {
  display: grid;
  place-items: center;
  width: var(--ds-size-112);
  height: var(--ds-size-112);
  margin: var(--ds-space-2) auto var(--ds-space-2);
  border-radius: var(--ds-radius-round);
  background: var(--ds-white-12);
}

.gift-info-heading {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.gift-info-meta,
.gift-info-hint {
  margin: 0;
  color: var(--secondary-text-color, var(--ds-white-68));
}

.gift-info-header .gift-info-meta {
  color: var(--ds-white-68);
}

.gift-info-meta.is-centered {
  text-align: center;
}

.gift-info-body {
  padding: var(--ds-space-5);
}

.gift-info-title {
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
  text-align: center;
}

.gift-info-price {
  font-size: var(--ds-text-xl-lg);
}

.gift-info-details {
  margin-top: var(--ds-space-2);
}

.gift-info-row {
  padding-inline: 0;
}

.gift-info-footer {
  padding: 0 var(--ds-space-5) var(--ds-space-5);
}
</style>

<style lang="scss">
@use "@/scss/shared" as *;
.popup-star-gift-info {
  $parent: ".popup";
  --popup-width: var(--ds-size-420);
  --popup-border-radius: var(--ds-radius-lg-xl);

  #{$parent} {
    &-container {
      overflow: visible;
      padding: var(--ds-space-4);
    }

    &-body {
      overflow: visible;
    }

    &-footer {
      margin: var(--ds-space-4) calc(var(--ds-space-4) * -1) calc(var(--ds-space-4) * -1);

      .btn-primary {
        display: flex;
        align-items: center;
        justify-content: center;
        height: var(--ds-space-12);
        gap: var(--ds-space-1);

        .tgico {
          font-size: var(--ds-text-2xl);
        }
      }
    }
  }

  .currency-star-icon {
    width: var(--ds-space-4);
    height: var(--ds-space-4);
  }

  .btn-menu-toggle {
    z-index: 3;
  }
}

.popup-star-gift-info-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: calc(var(--ds-space-4) * -1);
}

.popup-star-gift-info-header {
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
  padding-inline: var(--ds-space-4);
  width: 100%;
  border-top-left-radius: var(--ds-radius-lg-xl);
  border-top-right-radius: var(--ds-radius-lg-xl);
  overflow: hidden;

  .is-collectible & {
    padding-bottom: var(--ds-space-4);
  }
}

.popup-star-gift-info-backdrop {
  position: absolute;
  inset: 0;
}

.popup-star-gift-info-close {
  position: absolute;
  top: var(--ds-space-2);
  left: var(--ds-space-2);
}

.is-collectible .popup-star-gift-info-close,
.is-collectible .popup-star-gift-info-menu-toggle {
  color: var(--ds-color-white);
}

.popup-star-gift-info-sticker {
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  position: relative;
  margin-top: var(--ds-space-6);
}

.popup-star-gift-info-title {
  margin-top: var(--ds-space-4);
  font-size: var(--ds-text-3xl);
  line-height: var(--ds-leading-display);
  text-align: center;
  font-weight: var(--ds-weight-semibold);

  .is-collectible & {
    z-index: 1;
    color: var(--ds-color-white);
  }
}

.popup-star-gift-info-price {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: row;
  margin-top: var(--ds-space-1-5);
  gap: var(--ds-space-0-5);
  color: var(--green-color);
  font-weight: var(--ds-weight-medium);
}

.popup-star-gift-info-subtitle {
  margin-top: var(--ds-space-4);
  margin-bottom: var(--ds-space-1-5);
  text-align: center;
  font-size: var(--type-body-size);
  line-height: var(--ds-leading-heading);
  text-wrap: balance;

  .is-collectible & {
    color: var(--ds-white-80);
    z-index: 1;
    margin: 0;

    .peer-title {
      color: var(--ds-color-white);
      cursor: pointer;
    }
  }
}

.popup-star-gift-info-subtitle-unavailable {
  margin-top: var(--ds-space-3-5);
  text-align: center;
  font-size: var(--type-body-size);
  line-height: var(--ds-leading-heading);
  color: var(--danger-color);
}

.popup-star-gift-info-actions {
  margin-top: var(--ds-space-4);
  z-index: 1;
  display: flex;
  flex-direction: row;
  gap: var(--ds-space-2-5);
  width: 100%;
}

.popup-star-gift-info-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex: 1;
  color: var(--ds-color-white);
  background-color: var(--ds-white-10);
  padding: var(--ds-space-1-5);
  padding-bottom: var(--ds-space-2);
  border-radius: var(--ds-radius-md-lg);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-none);

  .tgico {
    font-size: var(--ds-text-3xl);
    padding: var(--ds-space-1);
  }

  &:hover {
    background-color: var(--ds-white-15);
  }
}

.popup-star-gift-info-change-price {
  position: absolute;
  top: var(--ds-space-3);
  right: var(--ds-space-12-5);
  z-index: 1;
  color: var(--ds-color-white);
  background-color: var(--ds-white-10);
  padding-inline: var(--ds-space-2);
  height: var(--ds-space-7-5);
  border-radius: var(--ds-radius-pill);

  .tgico {
    font-size: var(--ds-text-xl);
    padding: 0;
  }

  .xtr, .ton-amount {
    display: flex;
    align-items: center;
    gap: var(--ds-space-1);
    font-weight: var(--ds-weight-semibold);
    font-size: var(--type-caption-size);
  }

  .ton-amount-icon {
    margin-top: calc(var(--ds-space-0-5) * -1);
  }
}

.popup-star-gift-info-table {
  margin-top: var(--ds-space-4);
  padding-inline: var(--ds-space-4);
  width: 100%;
}

.popup-star-gift-info-table-cell {
  padding: var(--ds-space-2) var(--ds-space-2-5)!important;
  overflow: hidden;
}

.popup-star-gift-info-attribute-value {
  display: flex;
  align-items: center;
  gap: var(--ds-space-1-5);

  .rarity {
    color: rgb(var(--primary-color-rgb));

    &-green {
      --primary-color-rgb: 34, 180, 71;
    }

    &-blue {
      --primary-color-rgb: 37, 163, 185;
    }

    &-violet {
      --primary-color-rgb: 175, 82, 222;
    }

    &-gold {
      --primary-color-rgb: 213, 126, 50;
    }
  }
}

.popup-star-gift-info-hint {
  margin-block: var(--ds-space-5) var(--ds-space-1-5);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
  color: var(--secondary-text-color);

  & + & {
    margin-top: var(--ds-space-1-5);
  }
}

.popup-star-gift-info-menu-toggle {
  position: absolute;
  top: var(--ds-space-2);
  right: var(--ds-space-2);
  z-index: 1;
}

.popup-star-gift-info-tooltip {
  white-space: nowrap;
  max-width: 100%!important;
}

.popup-star-gift-info-footer-unique {
  text-align: center;
  background-color: var(--background-color);
  padding: var(--ds-space-2-5) var(--ds-space-3);

  .peer-title {
    color: var(--primary-color);
    cursor: pointer;
  }
}
.popup-star-gift-info .popup-footer .popup-star-gift-info-resale-button-twoline {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 0;
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-tight);
  height: var(--ds-space-12);

  .tgico {
    font-size: var(--ds-text-md);
  }

  .ton-amount-icon {
    margin-top: var(--ds-space-0-5);
  }
}

.popup-star-gift-info-resale-stars-amount {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-snug);
  color: var(--ds-white-60);
  margin-top: var(--ds-space-0-5);
  text-transform: none;
}

.popup-star-gift-info-attribute-clickable {
  color: var(--primary-color);
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
}

.popup-star-gift-info-snackbar {
  top: calc(var(--ds-space-14) * -1);
  bottom: initial !important;
  left: 0;
  right: 0;
  z-index: -1;
}

.popup-star-gift-info-original {
  text-align: center;

  &.has-delete {
    display: flex;
    text-align: left;
    align-items: center;
    justify-content: space-between;
    gap: var(--ds-space-2);
  }

  .btn-icon {
    flex-shrink: 0;
  }
}

.popup-star-gift-info-upgrade-backdrops {
  position: absolute;
  inset: 0;
  z-index: 0;
  opacity: 1;
  transition: opacity var(--ds-duration-md) ease-in;

  &.finishing {
    opacity: 0;
  }
}

.popup-star-gift-info-upgrade-models-container {
  width: calc(100% + var(--ds-space-8));
  margin-inline: calc(var(--ds-space-4) * -1);
  height: var(--ds-size-120);
  position: relative;
  margin-top: var(--ds-space-6);
  overflow: hidden;
  z-index: 1;

  .preloader .preloader-path {
    stroke: var(--ds-color-white);
  }
}

.popup-star-gift-info-upgrade-models {
  display: flex;
  flex-direction: row;
  gap: var(--ds-space-16);
  position: absolute;
  left: 0;
  top: 0;
  height: var(--ds-size-120);
}

.popup-star-gift-info-upgrade-model {
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  flex-shrink: 0;
  position: relative;
  opacity: 1;

  .popup-star-gift-info-upgrade-models.finishing &:not(.last) {
    transition: opacity var(--ds-duration-md) ease-in;
    opacity: 0!important;
  }
}
</style>
