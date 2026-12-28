<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import bigInt from 'big-integer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {STARS_CURRENCY, TON_CURRENCY} from '@appManagers/constants';
import {getCollectibleName} from '@appManagers/utils/gifts/getCollectibleName';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {getIconContent} from '@components/icon';
import PopupElement from '@components/popups';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {
  buildStarsOrTonAmount,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';
import PopupStars from '@components/popups/stars';
import paymentsWrapCurrencyAmount, {parseNanotonFromDecimal} from '@helpers/paymentsWrapCurrencyAmount';
import rootScope from '@lib/rootScope';
import {useAppConfig} from '@stores/appState';
import styles from '@components/popups/createStarGiftOffer.module.scss';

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
const closeIcon = getIconContent('close');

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
const currencyIcon = computed(() => getIconContent(ton.value ? 'ton' : 'star'));

const submitLabel = computed(() => {
  const wrapped = ton.value ?
    paymentsWrapCurrencyAmount(parseNanotonFromDecimal(offerAmount.value || '0').toString(), TON_CURRENCY) :
    paymentsWrapCurrencyAmount(offerAmount.value || '0', STARS_CURRENCY);
  return t('StarGiftOffer.CreateOfferSubmit', [wrapped]);
});

const canSubmit = computed(() => !submitting.value && !!offerAmount.value && !inputError.value);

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

function handleDurationChange(event) {
  offerDuration.value = Number(event.target.value);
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
FloatingStarsBalance(:extra-class="styles.balance" :ton="ton")
header.popup-header(:class="styles.popupHeader")
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
    span.tgico(aria-hidden="true") {{ closeIcon }}
  h2.popup-title {{ t('StarGiftOffer.CreateOfferTitle') }}
.popup-body(data-testid="create-star-gift-offer-popup-content")
  section.offer-section
    .offer-tabs(:class="styles.chipTabs" role="tablist")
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
    .offer-input-wrap(:class="[styles.input, {'is-error': !!errorText}]")
      span.tgico.offer-currency-icon(aria-hidden="true") {{ currencyIcon }}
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
    p.offer-caption {{ t(ton ? 'StarGiftOffer.CreateOfferSubtitleTON' : 'StarGiftOffer.CreateOfferSubtitleStars', [getCollectibleName(rawGift)]) }}
  section.offer-section
    label.offer-duration-row
      span {{ t('StarGiftOffer.OfferDuration') }}
      select.offer-duration-select(
        :value="offerDuration"
        data-testid="offer-duration-select"
        @change="handleDurationChange"
      )
        option(v-for="opt in DURATION_OPTIONS" :key="opt.value" :value="opt.value") {{ t('Hours', [opt.hours]) }}
    p.offer-caption {{ t(ton ? 'StarGiftOffer.OfferDurationDescriptionTON' : 'StarGiftOffer.OfferDurationDescriptionStars', [props.popupProps.peerTitle || '']) }}
footer.popup-footer(:class="styles.popupFooter")
  button.btn-primary.btn-color-primary(
    type="button"
    :disabled="!canSubmit"
    data-testid="offer-submit"
    @click="handleSubmit"
  ) {{ submitLabel }}
</template>

<style scoped>
.offer-section {
  display: grid;
  gap: var(--ds-space-2, var(--ds-space-2));
  padding: var(--ds-space-3, var(--ds-space-3)) var(--ds-space-4, var(--ds-space-4));
  background: var(--surface-color);
}

.offer-section + .offer-section {
  margin-top: var(--ds-space-2, var(--ds-space-2));
}

.offer-tabs {
  display: inline-flex;
  gap: var(--ds-space-1, var(--ds-space-1));
  padding: var(--ds-space-1, var(--ds-space-1));
  border-radius: var(--ds-radius-pill);
  background: var(--background-color);
  justify-self: center;
}

.offer-tab {
  border: 0;
  border-radius: var(--ds-radius-pill);
  padding: var(--ds-space-2, var(--ds-space-1-5)) var(--ds-space-3, var(--ds-space-3-5));
  background: transparent;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-md));
  font-weight: 500;
  cursor: pointer;
}

.offer-tab.is-active {
  background: var(--primary-color);
  color: var(--surface-color);
}

.offer-input-wrap {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2, var(--ds-space-2));
  padding: 0 var(--ds-space-3, var(--ds-space-3));
  min-height: 3rem;
  border: 1px solid var(--border-color);
  border-radius: var(--ds-radius-md, var(--ds-radius-lg));
  background: var(--surface-color);
}

.offer-input-wrap.is-error {
  border-color: var(--danger-color);
}

.offer-currency-icon {
  color: var(--primary-color);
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

.offer-caption {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-base));
  line-height: var(--type-caption-leading, 1.35);
}

.offer-duration-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-3, var(--ds-space-3));
  min-height: 2.75rem;
}

.offer-duration-select {
  border: 1px solid var(--border-color);
  border-radius: var(--ds-radius-sm, var(--ds-radius-md));
  padding: var(--ds-space-1, var(--ds-space-1)) var(--ds-space-2, var(--ds-space-2));
  background: var(--surface-color);
  color: var(--primary-color);
  font-size: var(--type-body-size, var(--ds-text-md));
}
</style>
