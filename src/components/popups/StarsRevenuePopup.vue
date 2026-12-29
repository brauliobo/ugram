<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {formatNanoton} from '@helpers/paymentsWrapCurrencyAmount';
import {getIconContent} from '@components/icon';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const tab = ref('overview');
const ton = ref(!!props.popupProps.ton);
const amount = ref('');
const withdrawing = ref(false);
const stats = computed(() => props.popupProps.stats);
const status = computed(() => stats.value?.status || {});
const transactions = computed(() => props.popupProps.transactions || []);
const connected = computed(() => props.popupProps.connected || []);
const suggested = computed(() => props.popupProps.suggested || []);
const loading = computed(() => props.popupProps.loading);
const error = computed(() => props.popupProps.error);
const available = computed(() => status.value.available_balance || 0);
const availableNumber = computed(() => {
  const value = available.value;
  if(!value)
    return 0;
  if(typeof value === 'object')
    return Number(value.amount || 0) + Number(value.nanos || 0) / 1e9;
  return Number(value);
});
const withdrawalEnabled = computed(() => !!status.value.withdrawal_enabled);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function formatAmount(value) {
  if(!value)
    return '0';
  if(ton.value)
    return formatNanoton(String(typeof value === 'object' ? value.amount || 0 : value));
  const number = typeof value === 'object' ? Number(value.amount || 0) + Number(value.nanos || 0) / 1e9 : Number(value);
  return numberThousandSplitterForStars(Math.round(number));
}

function selectTab(nextTab) {
  tab.value = nextTab;
  props.popupProps.onTab?.(nextTab);
}

async function withdraw() {
  if(withdrawing.value)
    return;
  withdrawing.value = true;
  try {
    await props.popupProps.onWithdraw?.({ton: ton.value, amount: amount.value ? Number(amount.value) : undefined});
  }
  finally {
    withdrawing.value = false;
  }
}

function toggleCurrency() {
  ton.value = !ton.value;
  props.popupProps.onCurrency?.(ton.value);
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div.stars-revenue-popup(data-testid="stars-revenue-popup")
  header.stars-revenue-header
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    h2 {{ t('StarsRevenue') }}
    button.stars-revenue-currency(type="button" data-testid="stars-revenue-currency" @click="toggleCurrency") {{ t(ton ? 'GramBalance' : 'TelegramStars') }}
  nav.stars-revenue-tabs(role="tablist" :aria-label="t('StarsRevenue')")
    button(type="button" role="tab" :aria-selected="tab === 'overview'" @click="selectTab('overview')") {{ t('StarsRevenueOverview') }}
    button(type="button" role="tab" :aria-selected="tab === 'transactions'" @click="selectTab('transactions')") {{ t('StarsTransactionsAll') }}
    button(type="button" role="tab" :aria-selected="tab === 'affiliates'" @click="selectTab('affiliates')") {{ t('StarsRevenueAffiliates') }}
  div.stars-revenue-body(:aria-busy="loading")
    p.stars-revenue-error(v-if="error" role="alert") {{ error }}
    p.stars-revenue-loading(v-else-if="loading" role="status") {{ t('Loading') }}
    template(v-else-if="tab === 'overview'")
      dl.stars-revenue-cards
        div
          dt {{ t('StarsRevenueCurrent') }}
          dd {{ formatAmount(status.current_balance) }}
        div
          dt {{ t('StarsRevenueAvailable') }}
          dd {{ formatAmount(status.available_balance) }}
        div
          dt {{ t('StarsRevenueTotal') }}
          dd {{ formatAmount(status.overall_revenue) }}
      p.stars-revenue-next(v-if="status.next_withdrawal_at") {{ t('StarsRevenueNextWithdrawal') }}: {{ status.next_withdrawal_at }}
      p.stars-revenue-permission(v-if="!withdrawalEnabled") {{ t('StarsRevenueWithdrawalUnavailable') }}
      label.stars-revenue-amount
        span {{ t('StarsRevenueAmount') }}
        input(v-model="amount" inputmode="numeric" :placeholder="formatAmount(available)" :aria-label="t('StarsRevenueAmount')")
      button.btn-primary(type="button" :disabled="withdrawing || !withdrawalEnabled || availableNumber <= 0" data-testid="stars-revenue-withdraw" @click="withdraw") {{ t(withdrawing ? 'Loading' : 'StarsRevenueWithdraw') }}
      button.btn-secondary(v-if="props.popupProps.onAds" type="button" data-testid="stars-revenue-ads" @click="props.popupProps.onAds()") {{ t('StarsRevenueAds') }}
    template(v-else-if="tab === 'transactions'")
      p.stars-revenue-empty(v-if="!transactions.length") {{ t('StarsRevenueNoTransactions') }}
      ul.stars-revenue-list(v-else)
        li(v-for="transaction in transactions" :key="transaction.id || transaction.date")
          span {{ transaction.title || t('TelegramStars') }}
          strong {{ formatAmount(transaction.amount) }}
      button.btn-secondary(v-if="props.popupProps.onLoadMore && props.popupProps.hasMore" type="button" :disabled="props.popupProps.loadingMore" @click="props.popupProps.onLoadMore()") {{ t(props.popupProps.loadingMore ? 'Loading' : 'More') }}
    template(v-else)
      p.stars-revenue-empty(v-if="!connected.length && !suggested.length") {{ t('StarsRevenueNoAffiliates') }}
      section(v-if="connected.length")
        h3 {{ t('StarsRevenueConnected') }}
        ul.stars-revenue-list
          li(v-for="item in connected" :key="item.url || item.bot_id")
            span {{ item.title || item.url || item.bot_id }}
            span {{ formatAmount(item.revenue) }}
            button.btn-icon(type="button" :aria-label="t('StarsRevenueRevoke')" @click="props.popupProps.onRevoke?.(item)") ×
      section(v-if="suggested.length")
        h3 {{ t('StarsRevenueSuggested') }}
        ul.stars-revenue-list
          li(v-for="item in suggested" :key="item.bot_id")
            span {{ item.title || item.bot_id }}
            button.btn-secondary(type="button" @click="props.popupProps.onConnect?.(item)") {{ t('Add') }}
</template>

<style scoped>
.stars-revenue-popup { display:grid; gap: var(--ds-space-4); width:min(var(--ds-size-600), calc(100vw - var(--ds-space-8))); max-width: 100%; box-sizing: border-box; max-height:min(var(--ds-size-672), 90vh); padding: var(--ds-space-5); overflow:auto; color:var(--primary-text-color); }
.stars-revenue-header { display:flex; align-items:center; gap: var(--ds-space-3); }
.stars-revenue-header h2 { flex:1; margin: 0; text-align:center; }
.stars-revenue-currency { border:0; border-radius: var(--ds-radius-xl); padding: var(--ds-space-1-5) var(--ds-space-3); color:var(--primary-color); background:var(--surface-color); cursor:pointer; }
.stars-revenue-tabs { display:flex; gap: var(--ds-space-1-5); border-bottom:var(--ds-border); }
.stars-revenue-tabs button { border:0; border-bottom:var(--ds-border-medium-transparent); padding: var(--ds-space-2) var(--ds-space-3); color:var(--secondary-text-color); background:transparent; cursor:pointer; }
.stars-revenue-tabs button[aria-selected="true"] { border-bottom-color:var(--primary-color); color:var(--primary-color); }
.stars-revenue-body { display:grid; gap: var(--ds-space-4); min-height:var(--ds-size-160); }
.stars-revenue-cards { display:grid; grid-template-columns:repeat(3, 1fr); gap: var(--ds-space-2-5); margin: 0; }
.stars-revenue-cards div { display:grid; gap: var(--ds-space-1); border-radius: var(--ds-radius-lg); padding: var(--ds-space-3); background:var(--surface-color); }
.stars-revenue-cards dt { color:var(--secondary-text-color); font-size: var(--ds-text-base); }
.stars-revenue-cards dd { margin: 0; font-size: var(--ds-text-xl-lg); font-weight:var(--ds-weight-semibold); }
.stars-revenue-amount { display:grid; gap: var(--ds-space-1-5); }
.stars-revenue-amount input { border:var(--ds-border); border-radius: var(--ds-radius-md); padding: var(--ds-space-2-5); color:inherit; background:var(--background-color); font:inherit; }
.stars-revenue-list { display:grid; gap: var(--ds-space-2); margin: 0; padding: 0; list-style:none; }
.stars-revenue-list li { display:flex; align-items:center; gap: var(--ds-space-3); border-radius: var(--ds-radius-md); padding: var(--ds-space-2) var(--ds-space-2-5); background:var(--surface-color); }
.stars-revenue-list li > span:first-child { flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.stars-revenue-empty,
.stars-revenue-loading,
.stars-revenue-error,
.stars-revenue-next,
.stars-revenue-permission { margin: 0; color:var(--secondary-text-color); }
.stars-revenue-error { color:var(--danger-color); }
@media (max-width: 32rem) { .stars-revenue-cards { grid-template-columns:1fr; } }
</style>
