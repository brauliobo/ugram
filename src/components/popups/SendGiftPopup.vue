<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter, toPlainText} from '@/vue/adapters';
import {STARS_CURRENCY} from '@appManagers/constants';
import {getIconContent} from '@components/icon';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import StarGiftBadge from '@components/stargifts/StarGiftBadge.vue';
import StarGiftsGrid from '@components/stargifts/StarGiftsGrid.vue';
import StarGiftSticker from '@components/stargifts/StarGiftSticker.vue';
import {formatMonthsDuration} from '@helpers/date';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatCurrencyPlain} from '@helpers/paymentsWrapCurrencyAmount';
import styles from './sendGiftPopup.module.scss';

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

const hasCollectibles = computed(() => giftOptions.value.some((item) => (
  item.isResale ||
  (item.raw?.availability_remains > 0 && item.raw?.upgrade_stars !== undefined)
)));

const filteredGiftOptions = computed(() => {
  if(category.value !== 'collectibles') return giftOptions.value;
  return giftOptions.value.filter((item) => (
    item.isResale ||
    (item.raw?.availability_remains > 0 && item.raw?.upgrade_stars !== undefined)
  ));
});

const headerTitle = computed(() => {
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

const chosenTotalStars = computed(() => {
  if(!chosen.value) return 0;
  if(chosen.value.type === 'premium') {
    return Number(chosen.value.priceStars || 0);
  }
  const baseStars = Number(chosen.value.raw?.stars || 0);
  const upgradeStars = withUpgrade.value ? Number(chosen.value.raw?.upgrade_stars || 0) : 0;
  return baseStars + upgradeStars;
});

const chosenPriceText = computed(() => {
  if(!chosen.value) return '';
  if(chosenIsStarsPayment.value) {
    return formatCurrencyPlain(chosenTotalStars.value, STARS_CURRENCY);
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
  if(item.raw?._ === 'starGift' && item.raw.availability_remains === 0 && !item.isResale) {
    return;
  }
  chosen.value = {type: 'stargift', ...item};
  withUpgrade.value = !!item.raw?.upgrade_stars && !isToSelf.value;
  payWithStars.value = false;
}

function back() {
  chosen.value = undefined;
  message.value = '';
  anonymous.value = false;
  payWithStars.value = false;
  withUpgrade.value = false;
}

async function submit() {
  if(!chosen.value || sending.value) return;
  sending.value = true;
  try {
    await props.popupProps.onSubmit({
      gift: chosen.value,
      message: message.value,
      anonymous: anonymous.value,
      payWithStars: payWithStars.value,
      withUpgrade: withUpgrade.value
    });
  } catch(error) {
    props.controller.setError(error);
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

const closeIcon = getIconContent('close');
const backIcon = getIconContent('back');
const starIcon = getIconContent('star');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="send-gift-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t(chosen ? 'Back' : 'Close')" @click="chosen ? back() : props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ chosen ? backIcon : closeIcon }}
    h2(:class="styles.title") {{ headerTitle }}
    FloatingStarsBalance(:extra-class="styles.balance")
  div(v-if="loading" :class="styles.loading" role="status") {{ t('Loading') }}
  div(v-else-if="!chosen" :class="styles.body")
    section(v-if="showPremiumSection" :class="styles.section" data-testid="send-gift-premium-section")
      h3(:class="styles.sectionTitle") {{ t('GiftPremium') }}
      p(:class="styles.sectionSubtitle") {{ t('GiftTelegramPremiumDescription', [peerName]) }}
      div(:class="styles.premiumGrid")
        button(
          v-for="option in premiumOptions"
          :key="`premium-${option.months}`"
          type="button"
          :class="styles.premiumCard"
          data-testid="send-gift-premium-card"
          @click="choosePremium(option)"
        )
          StarGiftBadge(v-if="option.discountPercent" :class="styles.discountBadge") -{{ Math.round(option.discountPercent) }}%
          StarGiftSticker(:class="styles.premiumSticker" :lottie-name="`Gift${option.months}`" :size="72" fallback-icon="gift_premium")
          strong(:class="styles.premiumDuration") {{ formatDurationMonths(option.months) }}
          span(:class="styles.premiumLabel") {{ t('PremiumStickersShort') }}
          span(:class="styles.premiumPrice") {{ formatCurrencyPlain(option.price, option.currency) }}
          span(v-if="option.priceStars" :class="styles.premiumStars")
            span {{ t('PremiumOr') }}
            span(:class="styles.starPill")
              span.tgico(aria-hidden="true") {{ starIcon }}
              span {{ numberThousandSplitterForStars(option.priceStars) }}
    section(:class="styles.section" data-testid="send-gift-stars-section")
      h3(v-if="showPremiumSection" :class="styles.sectionTitle") {{ t('StarGiftSendGift') }}
      p(:class="styles.sectionSubtitle") {{ starGiftsSubtitle }}
      div(v-if="hasCollectibles" :class="styles.tabs" role="tablist")
        button(
          type="button"
          role="tab"
          :aria-selected="category === 'all'"
          :class="[styles.tab, category === 'all' && styles.tabActive]"
          data-testid="send-gift-tab-all"
          @click="category = 'all'"
        ) {{ t('StarGiftCategoryAll') }}
        button(
          type="button"
          role="tab"
          :aria-selected="category === 'collectibles'"
          :class="[styles.tab, category === 'collectibles' && styles.tabActive]"
          data-testid="send-gift-tab-collectibles"
          @click="category = 'collectibles'"
        ) {{ t('StarGiftCategoryCollectibles') }}
      StarGiftsGrid(
        :class="styles.starsGrid"
        :items="filteredGiftOptions"
        :view="'list'"
        :renderer-factory="props.popupProps.rendererFactory"
        :on-click="chooseStarGift"
      )
  form(v-else :class="styles.form" data-testid="send-gift-confirm-form" @submit.prevent="submit")
    div(:class="styles.preview")
      StarGiftSticker(
        :class="styles.previewSticker"
        :gift="chosen.type === 'stargift' ? chosen : undefined"
        :lottie-name="chosen.type === 'premium' ? `Gift${chosen.months}` : undefined"
        :size="108"
        :show-backdrop="!!chosen.collectibleAttributes"
        :fallback-icon="chosen.type === 'premium' ? 'gift_premium' : 'gift'"
      )
      strong(:class="styles.previewTitle") {{ chosenTitle }}
      span(:class="styles.previewPrice")
        template(v-if="chosenIsStarsPayment")
          span.tgico(aria-hidden="true") {{ starIcon }}
          span {{ numberThousandSplitterForStars(chosenTotalStars) }}
        template(v-else) {{ chosenPriceText }}
    label(:class="styles.field")
      span {{ t('StarGiftMessagePlaceholder') }}
      textarea(v-model="message" maxlength="512" rows="3" :placeholder="t('StarGiftMessagePlaceholder')")
    label(v-if="chosen.type === 'stargift'" :class="styles.toggle")
      input(v-model="anonymous" type="checkbox")
      span {{ t('StarGiftHideMyName') }}
    label(v-if="chosen.type === 'stargift' && chosen.raw?.upgrade_stars && !isToSelf" :class="styles.toggle")
      input(v-model="withUpgrade" type="checkbox")
      span {{ t('StarGiftMakeUnique', ['★', numberThousandSplitterForStars(chosen.raw.upgrade_stars)]) }}
    label(v-if="chosen.type === 'premium' && chosen.priceStars" :class="styles.toggle")
      input(v-model="payWithStars" type="checkbox")
      span {{ t('PayWithStars', ['★', numberThousandSplitterForStars(chosen.priceStars)]) }}
    button.btn-primary.btn-color-primary(type="submit" :disabled="sending" data-testid="send-gift-submit") {{ submitButtonText }}
</template>
