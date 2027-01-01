<script setup>
import {BackendErrorKind} from '@backend/model';
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import bigInt from 'big-integer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';
import Select from '@/vue/common/inputs/Select.vue';
import PopupElement from '@components/popups';
import FloatingStarsBalance from '@components/popups/FloatingStarsBalance.vue';
import {
  formatGiftTon,
  buildStarsOrTonAmount,
  formatStarGiftApproxUsd,
  sanitizeStarGiftPriceInput,
  validateStarGiftPrice
} from '@components/popups/floatingStarsBalance';
import PopupStars from '@components/popups/stars';
import {formatCurrencyPlain, parseNanotonFromDecimal} from '@helpers/paymentsWrapCurrencyAmount';
import {limitsSource} from '@stores/sessionConfig';
import backend from '@backend';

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
const failed = ref(false);
const submitting = ref(false);
const inputRef = ref(null);

const limitsSnapshot = useObservableSnapshot(limitsSource);
const rawGift = computed(() => props.popupProps.gift?.raw);
const giftDetails = computed(() => backend.model.gift.details(rawGift.value));
const collectibleName = computed(() => (rawGift.value ? backend.model.gift.collectibleName(rawGift.value) : ''));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const limits = computed(() => {
  const cfg = limitsSnapshot.value;
  const minStars = giftDetails.value?.offerMinStars || 0;
  const maxStars = Math.max(minStars * 2, cfg.giftResaleStarsMax);
  const minStarsUsd = cfg.starsUsdSellRate * minStars;
  const minTonFromStars = parseNanotonFromDecimal(
    String(cfg.tonUsdRate ? minStarsUsd / cfg.tonUsdRate : 0)
  );
  const minTonFromConfig = bigInt(cfg.giftResaleTonMin);
  const minTon = bigInt.max(minTonFromStars, minTonFromConfig);
  const maxTon = bigInt.max(minTon.multiply(2), cfg.giftResaleTonMax);
  return {minStars, maxStars, minTon, maxTon};
});

const inputError = computed(() => validateStarGiftPrice(offerAmount.value, ton.value, limits.value));
const errorText = computed(() => inputError.value ? t(inputError.value[0], inputError.value[1]) : '');
const approxUsd = computed(() => formatStarGiftApproxUsd(offerAmount.value, ton.value, limitsSnapshot.value));
const currencyIconName = computed(() => (ton.value ? 'ton' : 'star'));

const submitLabel = computed(() => {
  const wrapped = ton.value ?
    formatGiftTon(parseNanotonFromDecimal(offerAmount.value || '0')) :
    formatCurrencyPlain(offerAmount.value || '0', backend.constants.virtualCurrency);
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

function handleInput(rawValue, event) {
  const clean = sanitizeStarGiftPriceInput(rawValue, ton.value);
  offerAmount.value = clean;
  if(event?.target && event.target.value !== clean) {
    event.target.value = clean;
  }
}

function handleDurationChange(value) {
  offerDuration.value = Number(value);
}

async function handleSubmit() {
  if(!canSubmit.value) return;
  failed.value = false;
  submitting.value = true;
  const starsAmount = buildStarsOrTonAmount(offerAmount.value, ton.value);
  try {
    await backend.payments.createGiftOffer({
      peerId: giftDetails.value?.ownerPeerId,
      slug: rawGift.value?.slug,
      amount: starsAmount,
      duration: offerDuration.value
    });
    props.popupProps.onCreated?.();
    props.controller.hide();
  } catch(err) {
    if(backend.model.error.kind(err) === BackendErrorKind.INSUFFICIENT_FUNDS) {
      PopupElement.createPopup(PopupStars, {
        itemPrice: starsAmount.amount,
        ton: ton.value,
        onTopup: async() => {
          await handleSubmit();
        },
        purpose: 'stargift'
      });
    } else {
      failed.value = true;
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
PopupLayout.offer-popup(
  :scrollable="false"
  gap="sm"
)
  FloatingStarsBalance(extra-class="offer-balance" :ton="ton")
  template(#header="")
    Stack.offer-header(direction="row" align="center" gap="sm")
      Button(
        variant="ghost"
        size="sm"
        icon="close"
        icon-only
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
      h2.offer-title {{ t('StarGiftOffer.CreateOfferTitle') }}
  Stack.offer-body(
    direction="column"
    gap="sm"
    data-testid="create-star-gift-offer-popup-content"
  )
    p(v-if="failed" role="alert") {{ t('Error.AnError') }}
    Section(variant="card" gap="sm" :caption="t(ton ? 'StarGiftOffer.CreateOfferSubtitleTON' : 'StarGiftOffer.CreateOfferSubtitleStars', [collectibleName])")
      Stack.offer-tabs-wrap(direction="row" justify="center" full-width)
        Stack.offer-tabs(direction="row" gap="xs" align="center" role="tablist")
          TogglePill.offer-tab(
            role="tab"
            size="sm"
            variant="subtle"
            :aria-selected="String(!ton)"
            :active="!ton"
            test-id="offer-tab-stars"
            :label="t('StarGiftOffer.CreateOfferStars')"
            @click="selectCurrency(false)"
          )
          TogglePill.offer-tab(
            role="tab"
            size="sm"
            variant="subtle"
            :aria-selected="String(ton)"
            :active="ton"
            test-id="offer-tab-ton"
            :label="t('StarGiftOffer.CreateOfferTON')"
            @click="selectCurrency(true)"
          )
      TextField(
        ref="inputRef"
        :model-value="offerAmount"
        type="text"
        :inputmode="ton ? 'decimal' : 'numeric'"
        :placeholder="t(ton ? 'StarGiftOffer.CreateOfferPlaceholderTON' : 'StarGiftOffer.CreateOfferPlacholderStars')"
        input-test-id="offer-amount-input"
        :class="{'is-invalid': !!errorText}"
        @input="handleInput"
      )
        template(#leading="")
          Icon(:name="currencyIconName" size="md" accent)
        template(#trailing="")
          span.offer-approx {{ approxUsd }}
      StateBlock(v-if="errorText" kind="error" compact :message="errorText" test-id="offer-amount-error")
    Section(variant="card" gap="sm" :caption="t(ton ? 'StarGiftOffer.OfferDurationDescriptionTON' : 'StarGiftOffer.OfferDurationDescriptionStars', [props.popupProps.peerTitle || ''])")
      Stack.offer-duration-row(direction="row" align="center" justify="between" gap="md")
        span {{ t('StarGiftOffer.OfferDuration') }}
        Select(
          select-test-id="offer-duration-select"
          :model-value="offerDuration"
          :options="durationSelectOptions"
          :aria-label="t('StarGiftOffer.OfferDuration')"
          variant="inline"
          compact
          @change="handleDurationChange"
        )
  template(#footer="")
    Stack.offer-footer(direction="row" full-width)
      Button(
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
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.offer-tab.is-active {
  background: var(--primary-color);
  color: var(--surface-color);
}

.offer-approx {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  white-space: nowrap;
}

.offer-duration-row {
  min-height: var(--ds-space-11);
}

.offer-footer {
  padding: var(--ds-space-3) var(--ds-space-4) var(--ds-space-4);
}
</style>
