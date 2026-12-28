<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import PopupElement from '@components/popups';
import PopupStars from '@components/popups/stars';
import paymentsWrapCurrencyAmount, {formatNanoton, nanotonToJsNumber} from '@helpers/paymentsWrapCurrencyAmount';
import rootScope from '@lib/rootScope';
import useStars from '@stores/stars';
import styles from '@components/popups/floatingStarsBalance.module.scss';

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

const iconChar = computed(() => getIconContent(props.ton ? 'ton' : 'star'));
const formattedAmount = computed(() => (
  props.ton ?
    formatNanoton(balanceValue.value ?? 0) :
    String(balanceValue.value ?? 0)
));
const convertedUsd = computed(() => {
  if(!props.ton) return '';
  if(tonUsdRate.value && balanceValue.value !== undefined) {
    return `~${paymentsWrapCurrencyAmount(nanotonToJsNumber(balanceValue.value) * tonUsdRate.value * 100, 'USD')}`;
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
  rootScope.managers.apiManager.getAppConfig().then((config) => {
    tonUsdRate.value = config?.latest?.ton_usd_rate ?? config?.ton_usd_rate;
  }).catch(() => {});
});

onBeforeUnmount(() => {
  unsubscribeBalance?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div(:class="[styles.container, extraClass]" data-testid="floating-stars-balance")
  span.i18n
    span.tgico(:class="{'stars-star-icon': !ton}" aria-hidden="true") {{ iconChar }}
    b {{ formattedAmount }}
  div(v-if="ton && convertedUsd" :class="styles.tonUsd") {{ convertedUsd }}
  a(v-if="!ton" :class="styles.getMore" role="button" tabindex="0" @click.prevent="openTopUp") {{ t('GetMoreStars') }}
</template>
