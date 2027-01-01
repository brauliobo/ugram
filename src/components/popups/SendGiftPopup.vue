<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import backend from '@backend';
import {createAdapterLifecycle, createI18nAdapter, toPlainText} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Grid from '@/vue/common/layout/Grid.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import StarGiftBadge from '@components/stargifts/StarGiftBadge.vue';
import GiftOptions from '@components/stargifts/GiftOptions.vue';
import {createStarGiftAuctionPopup} from '@components/popups/starGiftAuction';
import GiftMarket from '@components/stargifts/GiftMarket.vue';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {formatMonthsDuration} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const category = ref('all');
const chosen = ref();
const message = ref('');
const anonymous = ref(false);
const payWithStars = ref(false);
const withUpgrade = ref(false);
const sending = ref(false);

const loading = computed(() => props.popupProps.loading);
const premiumOptions = computed(() => props.popupProps.premiumOptions || []);
const giftOptions = computed(() => props.popupProps.giftOptions || []);
const peerName = computed(() => props.popupProps.peerName || '');
const isToSelf = computed(() => props.popupProps.peerId === props.popupProps.myId);
const showPremiumSection = computed(() => premiumOptions.value.length > 0 && !isToSelf.value);

function hasAvailableUpgrade(item) {
  if(item.isResale) return true;
  const details = backend.model.gift.details(item.raw);
  return details?.availability?.remains > 0 && details?.upgradeStars !== undefined;
}

const hasCollectibles = computed(() => giftOptions.value.some(hasAvailableUpgrade));

const filteredGiftOptions = computed(() => {
  if(category.value !== 'collectibles') return giftOptions.value;
  return giftOptions.value.filter(hasAvailableUpgrade);
});

const headerTitle = computed(() => {
  if(chosen.value?.isResale) return chosen.value.raw.title;
  if(chosen.value?.type === 'premium') return t('GiftPremium');
  return t(isToSelf.value ? 'StarGiftSendGiftSelf' : 'StarGiftSendGift');
});

const starGiftsSubtitle = computed(() => (
  isToSelf.value ?
    t('SendStarGiftSubtitleSelf') :
    t('SendStarGiftSubtitle', [peerName.value || t('Recipient')])
));

const chosenTitle = computed(() => {
  if(!chosen.value) return '';
  if(chosen.value.type === 'premium') {
    return `${formatDurationMonths(chosen.value.months)} ${t('PremiumStickersShort')}`;
  }
  return chosen.value.raw?.title || t('StarGift');
});

const chosenIsStarsPayment = computed(() => (
  chosen.value?.type === 'stargift' ||
  (chosen.value?.type === 'premium' && payWithStars.value && !!chosen.value?.priceStars)
));

const chosenDetails = computed(() => (
  chosen.value?.type === 'stargift' ? backend.model.gift.details(chosen.value.raw) : undefined
));

const chosenTotalStars = computed(() => {
  if(!chosen.value) return 0;
  if(chosen.value.type === 'premium') {
    return Number(chosen.value.priceStars || 0);
  }
  const baseStars = Number(chosen.value.raw?.stars || 0);
  const upgradeStars = withUpgrade.value ? Number(chosenDetails.value?.upgradeStars || 0) : 0;
  return baseStars + upgradeStars;
});

const chosenPriceText = computed(() => {
  if(!chosen.value) return '';
  if(chosenIsStarsPayment.value) {
    return formatCurrencyPlain(chosenTotalStars.value, backend.constants.virtualCurrency);
  }
  return formatCurrencyPlain(chosen.value.price, chosen.value.currency);
});

const submitButtonText = computed(() => (
  chosenPriceText.value ? t('StarGiftSend', [chosenPriceText.value]) : t('StarGiftSendGift')
));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function formatDurationMonths(months) {
  languageVersion.value;
  if(!months) return '';
  return toPlainText(formatMonthsDuration(months, false));
}

function choosePremium(option) {
  chosen.value = {type: 'premium', ...option};
  payWithStars.value = false;
  withUpgrade.value = false;
}

function chooseStarGift(item) {
  const details = backend.model.gift.details(item.raw);
  if(backend.model.gift.isRegular(item.raw) && details?.availability?.remains === 0 && !item.isResale) {
    return;
  }
  chosen.value = {type: 'stargift', ...item};
  withUpgrade.value = !!details?.upgradeStars && !isToSelf.value;
  payWithStars.value = false;
}

function back() {
  paymentError.value = '';
  chosen.value = undefined;
  message.value = '';
  anonymous.value = false;
  payWithStars.value = false;
  withUpgrade.value = false;
}

const paymentError = ref('');

async function submit() {
  paymentError.value = '';
  if(!chosen.value || sending.value) return;
  sending.value = true;
  try {
    await props.popupProps.onSubmit({
      amount: chosenTotalStars.value,
      gift: chosen.value,
      message: message.value,
      anonymous: anonymous.value,
      payWithStars: payWithStars.value,
      withUpgrade: withUpgrade.value
    });
  } catch(error) {
    paymentError.value = error.message || error.type || t('Error.AnError');
  } finally {
    sending.value = false;
  }
}

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
PopupLayout.send-gift-popup(
  :scrollable="false"
  gap="none"
  data-testid="send-gift-popup-content"
)
  template(#header="")
    Stack.send-gift-header(direction="row" align="center" gap="sm")
      Button(
        variant="ghost"
        size="sm"
        :icon="chosen ? 'back' : 'close'"
        icon-only
        :aria-label="t(chosen ? 'Back' : 'Close')"
        @click="chosen ? back() : props.controller.requestClose()"
      )
      h2.send-gift-title {{ headerTitle }}
      FloatingStarsBalance(extra-class="send-gift-balance")
  StateBlock(v-if="loading" kind="loading" :message="t('Loading')")
  Stack.send-gift-body(v-else-if="!chosen" direction="column" gap="none")
    Section.send-gift-section(
      v-if="showPremiumSection"
      variant="plain"
      :padded="false"
      gap="sm"
      data-testid="send-gift-premium-section"
    )
      SectionHeader.send-gift-section-title(:title="t('GiftPremium')")
      p.send-gift-section-subtitle {{ t('GiftTelegramPremiumDescription', [peerName]) }}
      Grid.send-gift-premium-grid(:columns="3" gap="sm")
        Button.send-gift-premium-card(
          v-for="option in premiumOptions"
          :key="`premium-${option.months}`"
          variant="secondary"
          test-id="send-gift-premium-card"
          @click="choosePremium(option)"
        )
          StarGiftBadge.send-gift-discount-badge(v-if="option.discountPercent") -{{ Math.round(option.discountPercent) }}%
          StarGiftSticker.send-gift-premium-sticker(:lottie-name="`Gift${option.months}`" :size="72" fallback-icon="gift_premium")
          strong.send-gift-premium-duration {{ formatDurationMonths(option.months) }}
          span.send-gift-premium-label {{ t('PremiumStickersShort') }}
          span.send-gift-premium-price {{ formatCurrencyPlain(option.price, option.currency) }}
          span.send-gift-premium-stars(v-if="option.priceStars")
            span {{ t('PremiumOr') }}
            span.ds-chip.send-gift-star-pill
              Icon(name="star" size="xs")
              span {{ numberThousandSplitterForStars(option.priceStars) }}
    Section.send-gift-section(
      variant="plain"
      :padded="false"
      gap="sm"
      data-testid="send-gift-stars-section"
    )
      SectionHeader.send-gift-section-title(v-if="showPremiumSection" :title="t('StarGiftSendGift')")
      p.send-gift-section-subtitle {{ starGiftsSubtitle }}
      GiftOptions(v-if="backend.supports('payments.gifts')" title="StarGiftActiveAuctions" :load="() => backend.payments.getGiftAuctions()")
        template(#default="{items}")
          Button(v-for="item in items" :key="item.raw.id" variant="secondary" @click="createStarGiftAuctionPopup(item.raw)") {{ item.raw.title }}
      Stack.send-gift-tabs(v-if="hasCollectibles" direction="row" justify="center" gap="xs" role="tablist")
        TogglePill.send-gift-tab(
          role="tab"
          size="sm"
          variant="subtle"
          :aria-selected="String(category === 'all')"
          :active="category === 'all'"
          test-id="send-gift-tab-all"
          :label="t('StarGiftCategoryAll')"
          @click="category = 'all'"
        )
        TogglePill.send-gift-tab(
          role="tab"
          size="sm"
          variant="subtle"
          :aria-selected="String(category === 'collectibles')"
          :active="category === 'collectibles'"
          test-id="send-gift-tab-collectibles"
          :label="t('StarGiftCategoryCollectibles')"
          @click="category = 'collectibles'"
        )
      StateBlock(v-if="!filteredGiftOptions.length" kind="empty" compact :message="t('NoResults')")
      StarGiftsGrid.send-gift-stars-grid(
        v-else=""
        :items="filteredGiftOptions"
        :view="'list'"
        :renderer-factory="props.popupProps.rendererFactory"
        :on-click="chooseStarGift"
      )
  GiftMarket.send-gift-body(
    v-else-if="chosen.isResale"
    :gift-id="chosen.raw.id"
    :recipient-id="props.popupProps.peerId"
    :on-paid="() => props.controller.hide()"
  )
  form.send-gift-form(v-else="" data-testid="send-gift-confirm-form" @submit.prevent="submit")
    p(v-if="paymentError" role="alert") {{ paymentError }}
    Stack.send-gift-preview(direction="column" align="center" gap="sm")
      StarGiftSticker.send-gift-preview-sticker(
        :gift="chosen.type === 'stargift' ? chosen : undefined"
        :lottie-name="chosen.type === 'premium' ? `Gift${chosen.months}` : undefined"
        :size="108"
        :show-backdrop="!!chosen.collectibleAttributes"
        :fallback-icon="chosen.type === 'premium' ? 'gift_premium' : 'gift'"
      )
      strong.send-gift-preview-title {{ chosenTitle }}
      span.ds-chip.send-gift-preview-price
        template(v-if="chosenIsStarsPayment")
          Icon(name="star" size="sm")
          span {{ numberThousandSplitterForStars(chosenTotalStars) }}
        template(v-else="") {{ chosenPriceText }}
    label.send-gift-field
      span.send-gift-field-label {{ t('StarGiftMessagePlaceholder') }}
      Textarea(
        v-model="message"
        :maxlength="512"
        :rows="3"
        :placeholder="t('StarGiftMessagePlaceholder')"
        :aria-label="t('StarGiftMessagePlaceholder')"
        variant="plain"
      )
    Checkbox(
      v-if="chosen.type === 'stargift'"
      v-model="anonymous"
      :label="t('StarGiftHideMyName')"
    )
    Checkbox(
      v-if="chosen.type === 'stargift' && chosenDetails?.upgradeStars && !isToSelf"
      v-model="withUpgrade"
      :label="t('StarGiftMakeUnique', ['★', numberThousandSplitterForStars(chosenDetails.upgradeStars)])"
    )
    Checkbox(
      v-if="chosen.type === 'premium' && chosen.priceStars"
      v-model="payWithStars"
      :label="t('PayWithStars', ['★', numberThousandSplitterForStars(chosen.priceStars)])"
    )
    Button(
      type="submit"
      variant="primary"
      size="lg"
      full-width
      :disabled="sending"
      :loading="sending"
      test-id="send-gift-submit"
    ) {{ submitButtonText }}
</template>

<style scoped>
.send-gift-popup {
  width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  overflow: hidden;
  background: var(--background-color);
  border-radius: var(--ds-radius-xl);
}

.send-gift-header {
  padding: var(--ds-space-3) var(--ds-space-4);
  background: var(--surface-color);
  border-bottom: var(--ds-border);
}

.send-gift-title {
  margin: 0;
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
}

:deep(.send-gift-balance) {
  position: static;
  margin-left: auto;
  flex-shrink: 0;
}

.send-gift-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding-bottom: var(--ds-space-4);
}

.send-gift-section {
  padding-top: var(--ds-space-4);
}

.send-gift-section-title {
  justify-content: center;
  padding: 0 var(--ds-space-4) var(--ds-space-1);
  color: var(--primary-text-color);
  font-size: var(--ds-text-2xl);
  text-align: center;
}

.send-gift-section-subtitle {
  margin: 0 var(--ds-space-4) var(--ds-space-3);
  text-align: center;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-ratio-normal);
  white-space: pre-line;
}

.send-gift-premium-grid {
  padding: 0 var(--ds-space-4);
}

.send-gift-premium-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-1);
  min-width: 0;
  overflow: hidden;
  padding: var(--ds-space-3) var(--ds-space-2);
  border: 0;
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  color: var(--primary-text-color);
  text-align: center;
  cursor: pointer;
}

.send-gift-premium-card :deep(.ds-button__label) {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-1);
  width: 100%;
}

.send-gift-premium-card:hover {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}

:deep(.send-gift-discount-badge) {
  top: var(--ds-space-1-5);
  right: var(--ds-space-1-5);
}

.send-gift-premium-sticker {
  width: var(--ds-size-72);
  max-width: 100%;
  height: var(--ds-size-72);
}

.send-gift-premium-duration {
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
  line-height: var(--ds-leading-ratio-tight);
}

.send-gift-premium-label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
}

.send-gift-premium-price {
  margin-top: var(--ds-space-0-5);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
}

.send-gift-premium-stars {
  display: inline-flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: var(--ds-space-1);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
}

.send-gift-star-pill {
  gap: var(--ds-space-0-5);
  padding: var(--ds-space-0-5) var(--ds-space-1-5);
  font-weight: var(--ds-weight-semibold);
}

.send-gift-tabs {
  padding: 0 var(--ds-space-4) var(--ds-space-3);
}

.send-gift-stars-grid {
  padding-top: var(--ds-space-1);
}

.send-gift-form {
  display: grid;
  gap: var(--ds-space-4);
  padding: var(--ds-space-4);
  overflow-y: auto;
}

.send-gift-preview {
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
  text-align: center;
}

.send-gift-preview-sticker {
  width: var(--ds-size-112);
  height: var(--ds-size-112);
}

.send-gift-preview-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-semibold);
}

.send-gift-preview-price {
  padding: var(--ds-space-1) var(--ds-space-3);
  font-size: var(--ds-text-md);
  font-weight: var(--ds-weight-semibold);
}

.send-gift-field {
  display: grid;
  gap: var(--ds-space-2);
}

.send-gift-field-label {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}
</style>
