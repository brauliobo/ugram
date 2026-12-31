<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, toRaw} from 'vue';
import bigInt from 'big-integer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import {
  buildStarsOrTonAmount,
  computeAfterCommission,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';
import {toastNew} from '@components/toast';
import {nanotonToJsNumber, parseNanotonFromDecimal} from '@helpers/paymentsWrapCurrencyAmount';
import backend from '@backend';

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

function handleInput(rawValue, event) {
  const clean = sanitizeStarGiftPriceInput(rawValue, ton.value);
  sellAmount.value = clean;
  if(event?.target && event.target.value !== clean) {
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
    await backend.payments.updateResalePrice(toRaw(gift.value.input), amount);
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
PopupLayout.sell-popup(
  :scrollable="false"
  gap="sm"
)
  template(#header="")
    Stack.sell-header(direction="row" align="center" gap="sm")
      Button(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      h2.sell-title {{ t('StarGiftSellTitlePopup') }}
  Stack.sell-body(
    direction="column"
    gap="sm"
    data-testid="sell-star-gift-popup-content"
  )
    Section(variant="card" gap="sm" :caption="receiveCaption")
      TextField(
        ref="inputRef"
        :model-value="sellAmount"
        type="text"
        :inputmode="ton ? 'decimal' : 'numeric'"
        :disabled="loading"
        :placeholder="t(ton ? 'StarGiftSellTitleTon' : 'StarGiftSellTitleStars')"
        input-test-id="sell-amount-input"
        :class="{'is-invalid': !!errorText}"
        @input="handleInput"
      )
        template(#leading="")
          Icon(:name="currencyIconName" size="md" accent)
        template(#trailing="")
          span.sell-approx {{ approxUsd }}
      StateBlock(v-if="errorText" kind="error" compact :message="errorText" test-id="sell-amount-error")
    Section(variant="card" gap="sm" :caption="t('StarGiftOnlyAcceptTonInfo')")
      Checkbox.sell-ton-row(
        :checked="ton"
        :disabled="loading"
        input-test-id="sell-ton-only"
        :label="t('StarGiftOnlyAcceptTon')"
        @change="handleTonChange"
      )
  template(#footer="")
    Stack.sell-footer(direction="row" full-width)
      Button(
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

.sell-approx {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  white-space: nowrap;
}

.sell-ton-row {
  min-height: var(--ds-space-11);
}

.sell-footer {
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4);
}
</style>
