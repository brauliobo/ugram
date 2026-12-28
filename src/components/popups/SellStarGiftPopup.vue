<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import bigInt from 'big-integer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {
  buildStarsOrTonAmount,
  computeAfterCommission,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';
import {toastNew} from '@components/toast';
import {nanotonToJsNumber, parseNanotonFromDecimal} from '@helpers/paymentsWrapCurrencyAmount';
import styles from '@components/popups/sellStarGift.module.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const closeIcon = getIconContent('close');
const inputRef = ref(null);

const gift = computed(() => props.popupProps.gift || {});
const appConfig = computed(() => props.popupProps.appConfig || {});
const allowUnlist = computed(() => !!props.popupProps.allowUnlist);

function resolveInitialAmount() {
  const g = props.popupProps.gift || {};
  const cfg = props.popupProps.appConfig || {};
  const floorPrice = props.popupProps.floorPrice;
  if(g.resellOnlyTon && g.resellPriceTon) {
    return String(nanotonToJsNumber(g.resellPriceTon));
  }
  if(g.resellPriceStars) {
    return String(g.resellPriceStars);
  }
  if(floorPrice) {
    return String(bigInt.min(floorPrice, cfg.stars_stargift_resale_amount_max));
  }
  return '';
}

const ton = ref(props.popupProps.gift?.resellOnlyTon ?? false);
const sellAmount = ref(resolveInitialAmount());
const loading = ref(false);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const limits = computed(() => ({
  minStars: appConfig.value.stars_stargift_resale_amount_min || 0,
  maxStars: appConfig.value.stars_stargift_resale_amount_max || 0,
  minTon: bigInt(appConfig.value.ton_stargift_resale_amount_min || 0),
  maxTon: bigInt(appConfig.value.ton_stargift_resale_amount_max || 0)
}));

const inputError = computed(() => validateStarGiftPrice(sellAmount.value, ton.value, limits.value));
const errorText = computed(() => inputError.value ? t(inputError.value[0], inputError.value[1]) : '');
const approxUsd = computed(() => formatStarGiftApproxUsd(sellAmount.value, ton.value, appConfig.value));
const currencyIcon = computed(() => getIconContent(ton.value ? 'ton' : 'star'));

const percentage = computed(() => (
  (ton.value ?
    appConfig.value.ton_stargift_resale_commission_permille :
    appConfig.value.stars_stargift_resale_commission_permille) / 10
));

const afterCommission = computed(() => {
  const raw = ton.value ?
    parseNanotonFromDecimal(sellAmount.value || '0').toString() :
    sellAmount.value;
  return computeAfterCommission(raw, ton.value, appConfig.value);
});

const receiveCaption = computed(() => {
  if(!sellAmount.value) {
    return t('StarGiftYouWillReceivePercent', [String(percentage.value)]);
  }
  return t(
    ton.value ? 'StarGiftYouWillReceiveTon' : 'StarGiftYouWillReceiveStars',
    [String(afterCommission.value), String(percentage.value)]
  );
});

const isUnlistAction = computed(() => !sellAmount.value && allowUnlist.value);
const confirmDisabled = computed(() => (
  loading.value || !!inputError.value || (!sellAmount.value && !allowUnlist.value)
));

function handleInput(event) {
  const clean = sanitizeStarGiftPriceInput(event.target.value, ton.value);
  sellAmount.value = clean;
  if(event.target.value !== clean) {
    event.target.value = clean;
  }
}

function handleTonChange(event) {
  ton.value = !!event.target.checked;
  sellAmount.value = '';
  void nextTick(() => inputRef.value?.focus());
}

async function handleConfirm() {
  if(confirmDisabled.value) return;
  loading.value = true;
  const amount = isUnlistAction.value ? null : buildStarsOrTonAmount(sellAmount.value, ton.value);
  try {
    await props.controller.managers.appGiftsManager.updateResalePrice(toRaw(gift.value.input), amount);
    props.popupProps.onFinish?.(amount === null ? 'unlist' : 'list');
    props.controller.hide();
  } catch(_error) {
    toastNew({langPackKey: 'Error.AnError'});
    loading.value = false;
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
header.popup-header
  button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
    span.tgico(aria-hidden="true") {{ closeIcon }}
  h2.popup-title {{ t('StarGiftSellTitlePopup') }}
.popup-body(data-testid="sell-star-gift-popup-content")
  section.sell-section
    .sell-input-wrap(:class="[styles.input, {'is-error': !!errorText}]")
      span.tgico.sell-currency-icon(aria-hidden="true") {{ currencyIcon }}
      input.sell-input(
        ref="inputRef"
        type="text"
        :inputmode="ton ? 'decimal' : 'numeric'"
        :value="sellAmount"
        :disabled="loading"
        :placeholder="t(ton ? 'StarGiftSellTitleTon' : 'StarGiftSellTitleStars')"
        data-testid="sell-amount-input"
        @input="handleInput"
      )
      span.sell-approx {{ approxUsd }}
    p.sell-error(v-if="errorText" role="alert" data-testid="sell-amount-error") {{ errorText }}
    p.sell-caption {{ receiveCaption }}
  section.sell-section
    label.sell-ton-row
      input(
        type="checkbox"
        :checked="ton"
        :disabled="loading"
        data-testid="sell-ton-only"
        @change="handleTonChange"
      )
      span {{ t('StarGiftOnlyAcceptTon') }}
    p.sell-caption {{ t('StarGiftOnlyAcceptTonInfo') }}
footer.popup-footer
  button.btn-primary.btn-color-primary(
    type="button"
    :disabled="confirmDisabled"
    data-testid="sell-confirm"
    @click="handleConfirm"
  ) {{ t(isUnlistAction ? 'StarGiftUnlistButton' : 'StarGiftSellButton') }}
</template>

<style scoped>
.sell-section {
  display: grid;
  gap: var(--ds-space-2, var(--ds-space-2));
  padding: var(--ds-space-3, var(--ds-space-3)) var(--ds-space-4, var(--ds-space-4));
  background: var(--surface-color);
}

.sell-section + .sell-section {
  margin-top: var(--ds-space-2, var(--ds-space-2));
}

.sell-input-wrap {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2, var(--ds-space-2));
  padding: 0 var(--ds-space-3, var(--ds-space-3));
  min-height: var(--ds-space-12);
  border: var(--ds-border);
  border-radius: var(--ds-radius-md, var(--ds-radius-lg));
  background: var(--surface-color);
}

.sell-input-wrap.is-error {
  border-color: var(--danger-color);
}

.sell-currency-icon {
  color: var(--primary-color);
}

.sell-input {
  flex: 1 1 auto;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--primary-text-color);
  font-size: var(--type-body-size, var(--ds-text-xl));
}

.sell-approx {
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-base));
  white-space: nowrap;
}

.sell-error {
  margin: 0;
  color: var(--danger-color);
  font-size: var(--type-caption-size, var(--ds-text-base));
}

.sell-caption {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size, var(--ds-text-base));
  line-height: var(--type-caption-leading, 1.35);
}

.sell-ton-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3, var(--ds-space-3));
  min-height: var(--ds-space-11);
  cursor: pointer;
}

.sell-ton-row input {
  width: var(--ds-space-4-5);
  height: var(--ds-space-4-5);
  accent-color: var(--primary-color);
}
</style>
