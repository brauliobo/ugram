<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Icon from '@/vue/common/display/Icon.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import PopupElement from '@components/popups';
import PopupStars from '@components/popups/stars';
import {formatCurrencyPlain, formatNanoton, nanotonToJsNumber} from '@helpers/paymentsWrapCurrencyAmount';
import rootScope from '@lib/rootScope';
import useStars from '@stores/stars';
import backend from '@backend';

const props = defineProps({
  ton: {type: Boolean, default: false},
  extraClass: {type: String, default: ''}
});

const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const balanceValue = ref(undefined);
const tonUsdRate = ref(undefined);
let unsubscribeBalance;

function bindBalance(isTon) {
  unsubscribeBalance?.();
  const accessor = useStars(!!isTon);
  balanceValue.value = accessor();
  unsubscribeBalance = accessor.subscribe?.((next) => {
    balanceValue.value = next;
  });
}

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const iconName = computed(() => (props.ton ? 'ton' : 'star'));
const formattedAmount = computed(() => (
  props.ton ?
    formatNanoton(balanceValue.value ?? 0) :
    String(balanceValue.value ?? 0)
));
const convertedUsd = computed(() => {
  if(!props.ton) return '';
  if(tonUsdRate.value && balanceValue.value !== undefined) {
    return `~${formatCurrencyPlain(nanotonToJsNumber(balanceValue.value) * tonUsdRate.value * 100, 'USD')}`;
  }
  return '~...';
});

function openTopUp() {
  PopupElement.createPopup(PopupStars);
}

watch(() => props.ton, (isTon) => {
  bindBalance(isTon);
}, {immediate: true});

onMounted(() => {
  i18n.subscribe(() => {
    languageVersion.value++;
  }, lifecycle);
  backend.session.getAppConfig?.().then((config) => {
    tonUsdRate.value = config?.latest?.ton_usd_rate ?? config?.ton_usd_rate;
  }).catch(() => {});
});

onBeforeUnmount(() => {
  unsubscribeBalance?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
Stack.floating-stars-balance(
  direction="column"
  align="center"
  gap="xs"
  :class="extraClass"
  data-testid="floating-stars-balance"
)
  span.i18n.floating-stars-balance__value
    Icon(:name="iconName" size="sm" :class="{'stars-star-icon': !ton}")
    b {{ formattedAmount }}
  span.floating-stars-balance__ton-usd(v-if="ton && convertedUsd") {{ convertedUsd }}
  a.floating-stars-balance__get-more(
    v-if="!ton"
    role="button"
    tabindex="0"
    @click.prevent="openTopUp"
  ) {{ t('GetMoreStars') }}
</template>

<style scoped>
.floating-stars-balance {
  position: absolute;
  padding: var(--ds-space-2-5) var(--ds-space-5);
  border-radius: var(--ds-radius-pill);
  background: var(--surface-color);
  font-size: var(--type-caption-size, var(--ds-text-sm));
  line-height: var(--ds-leading-none);
  white-space: nowrap;
}

.floating-stars-balance__value {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
}

.floating-stars-balance__get-more {
  color: var(--primary-color);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.floating-stars-balance__get-more:hover {
  text-decoration: underline;
}

.floating-stars-balance__ton-usd {
  color: var(--secondary-text-color);
}
</style>
