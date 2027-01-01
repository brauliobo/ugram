<script setup>
import StarsTransactionRow from '@components/popups/StarsTransactionRow.vue';
import {copyTextToClipboard} from '@helpers/clipboard';
import {computed, onBeforeUnmount, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Row from '@/vue/common/layout/Row.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';
import {formatWalletAmount} from '@/vue/settings/formatWalletAmount';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const tab = ref(props.popupProps.tab || 'overview');
const ton = ref(!!props.popupProps.ton);
const amount = ref('');
const withdrawing = ref(false);
const stats = computed(() => props.popupProps.stats);
const status = computed(() => stats.value?.status);
const statusDetails = computed(() => backend.model.payment.revenueStatusDetails(status.value));
const transactions = computed(() => props.popupProps.transactions || []);
const connected = computed(() => props.popupProps.connected || []);
const link = ref();
const resolving = ref(false);
const linkError = ref();
const suggested = computed(() => props.popupProps.suggested || []);
const loading = computed(() => props.popupProps.loading);
const error = computed(() => props.popupProps.error);
const available = computed(() => statusDetails.value?.availableBalance || 0);
const availableNumber = computed(() => statusDetails.value ? backend.model.payment.formatStarsAmount(available.value) : 0);
const withdrawalEnabled = computed(() => backend.model.payment.isWithdrawalEnabled(status.value));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function formatAmount(value) {
  return formatWalletAmount(value, ton.value);
}

async function resolveLink(item) {
  if(resolving.value) return;
  resolving.value = true;
  link.value = undefined;
  linkError.value = undefined;
  try {
    const result = await backend.payments.getConnectedStarRefBot(props.popupProps.peerId, item.botPeerId);
    const current = backend.model.payment.starRefBots(result).find((bot) => bot.url === item.url);
    if(current) link.value = current.url;
    else linkError.value = 'AffiliateProgramDisconnected';
  } catch{
    linkError.value = 'Error.AnError';
  } finally {
    resolving.value = false;
  }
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
    Button(
      variant="ghost"
      size="sm"
      icon="close"
      icon-only
      :aria-label="t('Close')"
      @click="props.controller.requestClose()"
    )
    h2 {{ t('StarsRevenue') }}
    Button(
      variant="secondary"
      size="sm"
      test-id="stars-revenue-currency"
      @click="toggleCurrency"
    ) {{ t(ton ? 'GramBalance' : 'TelegramStars') }}
  nav.stars-revenue-tabs(role="tablist" :aria-label="t('StarsRevenue')")
    TogglePill.stars-revenue-tab(
      role="tab"
      size="sm"
      variant="subtle"
      :aria-selected="String(tab === 'overview')"
      :active="tab === 'overview'"
      :label="t('StarsRevenueOverview')"
      @click="selectTab('overview')"
    )
    TogglePill.stars-revenue-tab(
      role="tab"
      size="sm"
      variant="subtle"
      :aria-selected="String(tab === 'transactions')"
      :active="tab === 'transactions'"
      :label="t('StarsTransactionsAll')"
      @click="selectTab('transactions')"
    )
    TogglePill.stars-revenue-tab(
      role="tab"
      size="sm"
      variant="subtle"
      :aria-selected="String(tab === 'affiliates')"
      :active="tab === 'affiliates'"
      :label="t('StarsRevenueAffiliates')"
      @click="selectTab('affiliates')"
    )
  div.stars-revenue-body(:aria-busy="loading")
    StateBlock(v-if="error" kind="error" compact :message="String(error)")
    StateBlock(v-else-if="loading" kind="loading" compact :message="t('Loading')")
    template(v-else-if="tab === 'overview' && statusDetails")
      dl.stars-revenue-cards
        div
          dt {{ t('StarsRevenueCurrent') }}
          dd {{ formatAmount(statusDetails.currentBalance) }}
        div
          dt {{ t('StarsRevenueAvailable') }}
          dd {{ formatAmount(statusDetails.availableBalance) }}
        div
          dt {{ t('StarsRevenueTotal') }}
          dd {{ formatAmount(statusDetails.overallRevenue) }}
      p.stars-revenue-next(v-if="statusDetails.nextWithdrawalAt") {{ t('StarsRevenueNextWithdrawal') }}: {{ statusDetails.nextWithdrawalAt }}
      p.stars-revenue-permission(v-if="!withdrawalEnabled") {{ t('StarsRevenueWithdrawalUnavailable') }}
      TextField(
        v-model="amount"
        inputmode="numeric"
        :label="t('StarsRevenueAmount')"
        :placeholder="formatAmount(available)"
        :aria-label="t('StarsRevenueAmount')"
      )
      Button(
        variant="primary"
        full-width
        :disabled="withdrawing || !withdrawalEnabled || availableNumber <= 0"
        :loading="withdrawing"
        test-id="stars-revenue-withdraw"
        @click="withdraw"
      ) {{ t(withdrawing ? 'Loading' : 'StarsRevenueWithdraw') }}
      Button(
        v-if="props.popupProps.onAds"
        variant="secondary"
        full-width
        test-id="stars-revenue-ads"
        @click="props.popupProps.onAds()"
      ) {{ t('StarsRevenueAds') }}
    template(v-else-if="tab === 'transactions'")
      StateBlock(v-if="!transactions.length" kind="empty" compact :message="t('StarsRevenueNoTransactions')")
      Stack(v-else gap="xs" full-width)
        StarsTransactionRow.stars-revenue-row(
          v-for="transaction in transactions"
          :key="transaction.id"
          :peer-id="props.popupProps.peerId"
          :transaction="transaction"
          :ton="ton"
          :t="t"
        )
      Button(
        v-if="props.popupProps.onLoadMore && props.popupProps.hasMore"
        variant="secondary"
        full-width
        :disabled="props.popupProps.loadingMore"
        :loading="props.popupProps.loadingMore"
        @click="props.popupProps.onLoadMore()"
      ) {{ t(props.popupProps.loadingMore ? 'Loading' : 'More') }}
    template(v-else)
      StateBlock(v-if="resolving || props.popupProps.loadingAffiliates" kind="loading" compact :message="t('Loading')")
      StateBlock(v-else-if="linkError" kind="error" compact :message="t(linkError)")
      StateBlock(v-else-if="!connected.length && !suggested.length" kind="empty" compact :message="t('StarsRevenueNoAffiliates')")
      section(v-if="connected.length")
        SectionHeader(variant="accent" :title="t('StarsRevenueConnected')")
        Stack(gap="xs" full-width)
          Row.stars-revenue-row(
            v-for="item in connected"
            :key="item.url || item.botPeerId"
            compact
            single-line
            :title="String(item.title || item.url || item.botPeerId)"
            clickable
            :disabled="resolving"
            :subtitle="item.url"
            :value="String(item.revenue)"
            @click="resolveLink(item)"
          )
            template(#actions="")
              Button(
                variant="danger"
                size="sm"
                icon="close"
                icon-only
                :aria-label="t('StarsRevenueRevoke')"
                @click="link = undefined; props.popupProps.onRevoke(item)"
              )
        Stack(v-if="link && connected.some((item) => item.url === link)" gap="xs" full-width)
          strong {{ t('AffiliateProgramLink') }}
          span.stars-revenue-link {{ link }}
          Button(variant="secondary" @click="copyTextToClipboard(link)") {{ t('CopyLink') }}
      section(v-if="suggested.length")
        SectionHeader(variant="accent" :title="t('StarsRevenueSuggested')")
        Stack(gap="xs" full-width)
          Row.stars-revenue-row(
            v-for="item in suggested"
            :key="item.botPeerId"
            compact
            single-line
            :title="String(item.title || item.botPeerId)"
          )
            template(#trailing="")
              Button(variant="secondary" size="sm" @click="props.popupProps.onConnect?.(item)") {{ t('Add') }}
</template>

<style scoped>
.stars-revenue-popup { display:grid; gap: var(--ds-space-4); width:min(var(--ds-size-600), calc(100vw - var(--ds-space-8))); max-width: 100%; box-sizing: border-box; max-height:min(var(--ds-size-672), 90vh); padding: var(--ds-space-5); overflow:auto; color:var(--primary-text-color); }
.stars-revenue-header { display:flex; align-items:center; gap: var(--ds-space-3); }
.stars-revenue-header h2 { flex:1; margin: 0; text-align:center; }
.stars-revenue-tabs { display:flex; gap: var(--ds-space-1-5); border-bottom:var(--ds-border); }
.stars-revenue-tabs button { border:0; border-bottom:var(--ds-border-medium-transparent); padding: var(--ds-space-2) var(--ds-space-3); color:var(--secondary-text-color); background:transparent; cursor:pointer; }
.stars-revenue-tabs button[aria-selected="true"] { border-bottom-color:var(--primary-color); color:var(--primary-color); }
.stars-revenue-body { display:grid; gap: var(--ds-space-4); min-height:var(--ds-size-160); }
.stars-revenue-cards { display:grid; grid-template-columns:repeat(3, 1fr); gap: var(--ds-space-2-5); margin: 0; }
.stars-revenue-cards div { display:grid; gap: var(--ds-space-1); border-radius: var(--ds-radius-lg); padding: var(--ds-space-3); background:var(--surface-color); }
.stars-revenue-cards dt { color:var(--secondary-text-color); font-size: var(--ds-text-base); }
.stars-revenue-cards dd { margin: 0; font-size: var(--ds-text-xl-lg); font-weight:var(--ds-weight-semibold); }
.stars-revenue-row { background: var(--surface-color); }
.stars-revenue-link { overflow-wrap: anywhere; }
.stars-revenue-next,
.stars-revenue-permission { margin: 0; color:var(--secondary-text-color); }
@media (max-width: 32rem) { .stars-revenue-cards { grid-template-columns:1fr; } }
</style>
