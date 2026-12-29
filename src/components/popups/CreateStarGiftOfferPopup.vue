<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import bigInt from 'big-integer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';
import {STARS_CURRENCY, TON_CURRENCY} from '@appManagers/constants';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import PopupElement from '@components/popups';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {
  buildStarsOrTonAmount,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';
import PopupStars from '@components/popups/stars';
import {formatCurrencyPlain, parseNanotonFromDecimal} from '@helpers/paymentsWrapCurrencyAmount';
import rootScope from '@lib/rootScope';
import {useAppConfig} from '@stores/appState';

const DURATION_OPTIONS = [
  {value: 21600, hours: 6},
  {value: 43200, hours: 12},
  {value: 86400, hours: 24},
  {value: 129600, hours: 36},
  {value: 172800, hours: 48},
  {value: 259200, hours: 72}
];

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const ton = ref(false);
const offerAmount = ref('');
const offerDuration = ref(86400);
const submitting = ref(false);
const inputRef = ref(null);

const appConfig = useAppConfig();
const rawGift = computed(() => props.popupProps.gift?.raw || {});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const limits = computed(() => {
  const minStars = rawGift.value.offer_min_stars || 0;
  const maxStars = Math.max(minStars * 2, appConfig.stars_stargift_resale_amount_max || 0);
  const minStarsUsd = (appConfig.stars_usd_sell_rate_x1000 || 0) / 1000 * minStars / 100;
  const minTonFromStars = parseNanotonFromDecimal(
    String(appConfig.ton_usd_rate ? minStarsUsd / appConfig.ton_usd_rate : 0)
  );
  const minTonFromConfig = bigInt(appConfig.ton_stargift_resale_amount_min || 0);
  const minTon = bigInt.max(minTonFromStars, minTonFromConfig);
  const maxTon = bigInt.max(minTon.multiply(2), appConfig.ton_stargift_resale_amount_max || 0);
  return {minStars, maxStars, minTon, maxTon};
});

const inputError = computed(() => validateStarGiftPrice(offerAmount.value, ton.value, limits.value));
const errorText = computed(() => inputError.value ? t(inputError.value[0], inputError.value[1]) : '');
const approxUsd = computed(() => formatStarGiftApproxUsd(offerAmount.value, ton.value, appConfig));
const currencyIconName = computed(() => (ton.value ? 'ton' : 'star'));

const submitLabel = computed(() => {
  const wrapped = ton.value ?
    formatCurrencyPlain(parseNanotonFromDecimal(offerAmount.value || '0').toString(), TON_CURRENCY) :
    formatCurrencyPlain(offerAmount.value || '0', STARS_CURRENCY);
  return t('StarGiftOffer.CreateOfferSubmit', [wrapped]);
});

const canSubmit = computed(() => !submitting.value && !!offerAmount.value && !inputError.value);
const durationSelectOptions = computed(() => DURATION_OPTIONS.map((opt) => ({
  value: opt.value,
  label: t('Hours', [opt.hours])
})));

function selectCurrency(nextTon) {
  if(ton.value === nextTon) return;
  ton.value = nextTon;
  offerAmount.value = '';
  void nextTick(() => inputRef.value?.focus());
}

function handleInput(event) {
  const clean = sanitizeStarGiftPriceInput(event.target.value, ton.value);
  offerAmount.value = clean;
  if(event.target.value !== clean) {
    event.target.value = clean;
  }
}

function handleDurationChange(value) {
  offerDuration.value = Number(value);
}

async function handleSubmit() {
  if(!canSubmit.value) return;
  submitting.value = true;
  const starsAmount = buildStarsOrTonAmount(offerAmount.value, ton.value);
  try {
    await rootScope.managers.appGiftsManager.createGiftOffer({
      peerId: getPeerId(rawGift.value.owner_id),
      slug: rawGift.value.slug,
      amount: starsAmount,
      duration: offerDuration.value
    });
    props.popupProps.onCreated?.();
    props.controller.hide();
  } catch(err) {
    if(err?.type === 'BALANCE_TOO_LOW') {
      PopupElement.createPopup(PopupStars, {
        itemPrice: starsAmount.amount,
        ton: ton.value,
        onTopup: async() => {
          await handleSubmit();
        },
        purpose: 'stargift'
      });
    }
  } finally {
    submitting.value = false;
  }
}

onMounted(async() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  await nextTick();
  inputRef.value?.focus();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsPopupLayout.offer-popup(
  :scrollable="false"
  gap="sm"
)
  FloatingStarsBalance(extra-class="offer-balance" :ton="ton")
  template(#header="")
    DsStack.offer-header(direction="row" align="center" gap="sm")
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      h2.offer-title {{ t('StarGiftOffer.CreateOfferTitle') }}
  DsStack.offer-body(
    direction="column"
    gap="sm"
    data-testid="create-star-gift-offer-popup-content"
  )
    DsSection(variant="card" gap="sm" :caption="t(ton ? 'StarGiftOffer.CreateOfferSubtitleTON' : 'StarGiftOffer.CreateOfferSubtitleStars', [getCollectibleName(rawGift)])")
      DsStack.offer-tabs-wrap(direction="row" justify="center" full-width)
        DsStack.offer-tabs(direction="row" gap="xs" align="center" role="tablist")
          button.offer-tab(
            type="button"
            role="tab"
            :aria-selected="!ton"
            :class="{'is-active': !ton}"
            data-testid="offer-tab-stars"
            @click="selectCurrency(false)"
          ) {{ t('StarGiftOffer.CreateOfferStars') }}
          button.offer-tab(
            type="button"
            role="tab"
            :aria-selected="ton"
            :class="{'is-active': ton}"
            data-testid="offer-tab-ton"
            @click="selectCurrency(true)"
          ) {{ t('StarGiftOffer.CreateOfferTON') }}
      DsStack.offer-input-wrap(
        direction="row"
        align="center"
        gap="sm"
        :class="{'is-error': !!errorText}"
      )
        DsIcon(:name="currencyIconName" size="md" accent)
        input.offer-input(
          ref="inputRef"
          type="text"
          :inputmode="ton ? 'decimal' : 'numeric'"
          :value="offerAmount"
          :placeholder="t(ton ? 'StarGiftOffer.CreateOfferPlaceholderTON' : 'StarGiftOffer.CreateOfferPlacholderStars')"
          data-testid="offer-amount-input"
          @input="handleInput"
        )
        span.offer-approx {{ approxUsd }}
      p.offer-error(v-if="errorText" role="alert" data-testid="offer-amount-error") {{ errorText }}
    DsSection(variant="card" gap="sm" :caption="t(ton ? 'StarGiftOffer.OfferDurationDescriptionTON' : 'StarGiftOffer.OfferDurationDescriptionStars', [props.popupProps.peerTitle || ''])")
      DsStack.offer-duration-row(direction="row" align="center" justify="between" gap="md")
        span {{ t('StarGiftOffer.OfferDuration') }}
        StandardSelect(
          select-test-id="offer-duration-select"
          :model-value="offerDuration"
          :options="durationSelectOptions"
          :aria-label="t('StarGiftOffer.OfferDuration')"
          variant="inline"
          compact
          @change="handleDurationChange"
        )
  template(#footer="")
    DsStack.offer-footer(direction="row" full-width)
      DsButton(
        variant="primary"
        size="lg"
        full-width
        :disabled="!canSubmit"
        :loading="submitting"
        test-id="offer-submit"
        @click="handleSubmit"
      ) {{ submitLabel }}
</template>

<style scoped>
.offer-popup {
  position: relative;
}

:deep(.offer-balance) {
  left: var(--ds-pct-50);
  top: calc(var(--ds-space-4) * -1);
  transform: translate(var(--ds-pct-neg-50), -100%);
  opacity: 1;
  z-index: -1;
}

.offer-header {
  padding: var(--ds-space-4) var(--ds-space-4) 0;
  background: var(--surface-color);
}

.offer-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
}

.offer-body {
  width: 100%;
}

.offer-tabs {
  padding: var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background: var(--background-color);
}

.offer-tab {
  border: 0;
  border-radius: var(--ds-radius-pill);
  padding: var(--ds-space-1-5) var(--ds-space-3-5);
  background: transparent;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-md));
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.offer-tab.is-active {
  background: var(--primary-color);
  color: var(--surface-color);
}

.offer-input-wrap {
  margin-top: var(--ds-space-1);
  padding: 0 var(--ds-space-3);
  min-height: var(--ds-space-12);
  border: var(--ds-border);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
}

.offer-input-wrap.is-error {
  border-color: var(--danger-color);
}

.offer-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--primary-text-color);
  font-size: var(--type-body-size, var(--ds-text-xl));
}

.offer-approx {
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-base));
  white-space: nowrap;
}

.offer-error {
  margin: 0;
  color: var(--danger-color);
  font-size: var(--type-caption-size, var(--ds-text-base));
}

.offer-duration-row {
  min-height: var(--ds-space-11);
}

.offer-footer {
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4);
}
</style>
