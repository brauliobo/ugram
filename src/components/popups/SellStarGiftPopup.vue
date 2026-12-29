<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import bigInt from 'big-integer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import {
  buildStarsOrTonAmount,
  computeAfterCommission,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';
import {toastNew} from '@components/toast';
import {nanotonToJsNumber, parseNanotonFromDecimal} from '@helpers/paymentsWrapCurrencyAmount';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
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
const currencyIconName = computed(() => (ton.value ? 'ton' : 'star'));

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

function handleTonChange(checked) {
  ton.value = !!checked;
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
DsPopupLayout.sell-popup(
  :scrollable="false"
  gap="sm"
)
  template(#header="")
    DsStack.sell-header(direction="row" align="center" gap="sm")
      DsButton(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      h2.sell-title {{ t('StarGiftSellTitlePopup') }}
  DsStack.sell-body(
    direction="column"
    gap="sm"
    data-testid="sell-star-gift-popup-content"
  )
    DsSection(variant="card" gap="sm" :caption="receiveCaption")
      DsStack.sell-input-wrap(
        direction="row"
        align="center"
        gap="sm"
        :class="{'is-error': !!errorText}"
      )
        DsIcon(:name="currencyIconName" size="md" accent)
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
    DsSection(variant="card" gap="sm" :caption="t('StarGiftOnlyAcceptTonInfo')")
      StandardCheckbox.sell-ton-row(
        :checked="ton"
        :disabled="loading"
        input-test-id="sell-ton-only"
        :label="t('StarGiftOnlyAcceptTon')"
        @change="handleTonChange"
      )
  template(#footer="")
    DsStack.sell-footer(direction="row" full-width)
      DsButton(
        variant="primary"
        size="lg"
        full-width
        :disabled="confirmDisabled"
        :loading="loading"
        test-id="sell-confirm"
        @click="handleConfirm"
      ) {{ t(isUnlistAction ? 'StarGiftUnlistButton' : 'StarGiftSellButton') }}
</template>

<style scoped>
.sell-header {
  padding: var(--ds-space-4) var(--ds-space-4) 0;
  background: var(--surface-color);
}

.sell-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
  font-weight: var(--ds-weight-semibold);
}

.sell-body {
  width: 100%;
}

.sell-input-wrap {
  margin-top: var(--ds-space-2);
  padding: 0 var(--ds-space-3);
  min-height: var(--ds-space-12);
  border: var(--ds-border);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
}

.sell-input-wrap.is-error {
  border-color: var(--danger-color);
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

.sell-ton-row {
  min-height: var(--ds-space-11);
}

.sell-footer {
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4);
}
</style>
