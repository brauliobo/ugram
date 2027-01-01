<script setup>
import StarsSubscriptions from '@components/popups/StarsSubscriptions.vue';
import StarsTransactionRow from '@components/popups/StarsTransactionRow.vue';
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import backend from '@backend';
import appNavigationController from '@components/appNavigationController';
import {getOverlayRoot} from '@helpers/appWindow';
import overlayCounter from '@helpers/overlayCounter';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import SearchInput from '@/vue/common/inputs/SearchInput.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  openExternal: {type: Function, required: true},
  rtl: {type: Boolean, default: false},
  t: {type: Function, required: true}
});
const RECIPIENT_SEARCH_DEBOUNCE_MS = 200;
const state = ref(props.controller.getSnapshot());
const recipientQuery = ref('');
const dialog = ref();
const overlayRoot = getOverlayRoot();
let restoreFocus;
let navigationItem;
let recipientSearchTimer;
const unsubscribe = props.controller.subscribe((snapshot) => {
  state.value = snapshot;
});
const title = computed(() => ({
  'gift-confirm': props.t('StarGiftSendGift'),
  'gift-options': props.t('StarGiftSendGift'),
  'gift-recipients': props.t('SendGiftTo'),
  premium: props.t('Premium.Boarding.Title'),
  wallet: props.t(state.value.ton ? 'MenuTelegramStarsTon' : 'MenuTelegramStars')
})[state.value.view] || '');
const canGoBack = computed(() => state.value.view === 'gift-options' || state.value.view === 'gift-confirm');
const showTopLoading = computed(() => {
  if(!state.value.loading) return false;
  if(state.value.view === 'gift-recipients') return !state.value.recipients.length;
  if(state.value.view === 'wallet') return !state.value.history.length && !state.value.walletBalance;
  return true;
});

function clearRecipientSearchTimer() {
  if(recipientSearchTimer !== undefined) {
    clearTimeout(recipientSearchTimer);
    recipientSearchTimer = undefined;
  }
}

function onRecipientSearch(value) {
  recipientQuery.value = value;
  clearRecipientSearchTimer();
  recipientSearchTimer = setTimeout(() => {
    recipientSearchTimer = undefined;
    void props.controller.searchRecipients(value);
  }, RECIPIENT_SEARCH_DEBOUNCE_MS);
}

function close() {
  if(state.value.busy) return;
  if(navigationItem) appNavigationController.removeItem(navigationItem);
  navigationItem = undefined;
  props.controller.close();
}

function restorePreviousFocus() {
  const element = restoreFocus;
  restoreFocus = undefined;
  if(element?.isConnected) element.focus();
}

function onOverlayClick(event) {
  if(event.target === event.currentTarget) close();
}

function onKeydown(event) {
  if(event.key === 'Escape') {
    event.preventDefault();
    if(canGoBack.value) props.controller.back();
    else close();
    return;
  }
  if(event.key !== 'Tab' || !dialog.value) return;
  const focusable = [...dialog.value.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex="0"]')];
  if(!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if(event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  }
  else if(!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function openPlan(plan) {
  if(plan.botUrl) {
    if(backend.supports('account.premiumEvents')) void backend.account.recordPremiumSelection();
    props.openExternal(plan.botUrl);
    close();
  }
}

watch(() => state.value.view, async(view, previous) => {
  if(view !== 'gift-recipients') {
    clearRecipientSearchTimer();
  }
  if(view === 'gift-recipients' && previous !== 'gift-options') {
    recipientQuery.value = '';
  }
  if(view && !previous) {
    restoreFocus = document.activeElement;
    overlayCounter.isOverlayActive = true;
    navigationItem = {
      type: 'popup',
      onPop: () => {
        if(state.value.busy) return false;
        if(canGoBack.value) {
          props.controller.back();
          return false;
        }
        navigationItem = undefined;
        return props.controller.close();
      }
    };
    appNavigationController.pushItem(navigationItem);
  }
  if(!view) {
    overlayCounter.isOverlayActive = false;
    if(navigationItem) appNavigationController.removeItem(navigationItem);
    navigationItem = undefined;
    restorePreviousFocus();
    return;
  }
  await nextTick();
  const initialControl = state.value.view === 'gift-recipients' ?
    dialog.value?.querySelector('[data-testid="settings-gift-recipient-search"]') :
    dialog.value?.querySelector('button, input, [tabindex="0"]');
  initialControl?.focus();
});
onBeforeUnmount(() => {
  clearRecipientSearchTimer();
  unsubscribe();
  if(state.value.view) overlayCounter.isOverlayActive = false;
  if(navigationItem) appNavigationController.removeItem(navigationItem);
  restorePreviousFocus();
});
</script>

<template lang="pug">
Teleport(:to="overlayRoot")
  .settings-overview-popup.popup.active(
    v-if="state.view"
    data-testid="settings-action-popup"
    :dir="rtl ? 'rtl' : 'ltr'"
    role="presentation"
    @click="onOverlayClick"
    @keydown="onKeydown"
  )
    .popup-container.z-depth-1(
      ref="dialog"
      role="dialog"
      aria-modal="true"
      :aria-busy="state.loading || state.loadingMore || state.busy ? 'true' : 'false'"
      :aria-label="title"
    )
      .popup-header
        button.popup-close.settings-overview-popup-back(
          v-if="canGoBack"
          type="button"
          :aria-label="t('Back')"
          @click="controller.back()"
        )
          Icon(name="back" size="lg")
        button.popup-close(
          v-else=""
          type="button"
          :aria-label="t('Close')"
          @click="close"
        )
          Icon(name="close" size="lg")
        .popup-title {{ title }}
      .popup-body
        StateBlock(v-if="state.error" kind="error" :message="state.error" compact)
        StateBlock(v-if="showTopLoading" kind="loading" :message="t('Loading')" compact)

        .settings-overview-premium(v-if="state.view === 'premium' && !state.loading")
          p.settings-overview-popup-copy(v-if="state.premiumActive") {{ t('TelegramPremiumSubscribedSubtitle') }}
          p.settings-overview-popup-copy(v-else="") {{ t('Premium.Boarding.Info') }}
          template(v-if="!state.premiumActive")
            Row(
              v-for="plan in state.premiumPlans"
              :key="plan.months"
              clickable
              :title="`${plan.months} ${t('Months')}`"
              :value="paymentsWrapCurrencyAmount(plan.amount, plan.currency, false, true, true)"
              :test-id="`settings-premium-plan-${plan.months}`"
              @click="openPlan(plan)"
            )

        .settings-overview-wallet(v-if="state.view === 'wallet'")
          .settings-overview-balance(data-testid="settings-wallet-balance")
            span {{ t('StarsBalance') }}
            strong {{ state.walletBalance }}
          StarsSubscriptions(v-if="!state.ton" :t="t")
          h3 {{ t('StarsTransactionsAll') }}
          .settings-overview-history(v-if="state.history.length" data-testid="settings-wallet-history")
            StarsTransactionRow.settings-overview-transaction(
              v-for="transaction in state.history"
              :key="transaction.id"
              :transaction="transaction"
              :ton="state.ton"
              :t="t"
            )
          StateBlock(v-else-if="!state.loading" kind="empty" :message="t('NoResult')" compact)
          Button(
            v-if="state.historyOffset"
            variant="ghost"
            size="md"
            full-width
            test-id="settings-wallet-load-more"
            :disabled="state.loading || state.loadingMore"
            @click="controller.loadMoreHistory()"
          ) {{ state.loadingMore ? t('Loading') : t('ShowMore') }}

        .settings-overview-recipients(v-if="state.view === 'gift-recipients'")
          SearchInput(
            :model-value="recipientQuery"
            input-test-id="settings-gift-recipient-search"
            :aria-label="t('Search')"
            :placeholder="t('Search')"
            @update:model-value="onRecipientSearch"
          )
          Row(
            v-for="recipient in state.recipients"
            :key="recipient.id"
            clickable
            single-line
            :title="recipient.name"
            :subtitle="recipient.username || ''"
            :test-id="`settings-gift-recipient-${recipient.id}`"
            @click="controller.selectRecipient(recipient)"
          )

        .settings-overview-gifts(v-if="state.view === 'gift-options' && !state.loading")
          StateBlock(
            v-if="!state.premiumOptions.length && !state.giftOptions.length"
            kind="empty"
            :message="t('GiftRecipientDoesNotAccept')"
            compact
          )
          Row(
            v-for="gift in [...state.premiumOptions, ...state.giftOptions]"
            :key="gift.id"
            clickable
            single-line
            :title="gift.title"
            :subtitle="gift.available !== undefined ? `${gift.available} ${t('StarGiftLimitedLeft')}` : ''"
            :value="gift.stars !== undefined ? `★ ${gift.stars}` : undefined"
            :test-id="`settings-gift-option-${gift.id}`"
            @click="controller.selectGift(gift)"
          )

        .settings-overview-gift-confirm(v-if="state.view === 'gift-confirm'")
          p {{ t('StarGiftSendGift') }} — {{ state.selectedRecipient.name }}
          .settings-overview-selected-gift {{ state.selectedGift.title }}
          Button(
            variant="primary"
            size="md"
            full-width
            test-id="settings-gift-send"
            :disabled="state.busy"
            @click="controller.sendGift()"
          ) {{ state.busy ? t('Loading') : t('Send') }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.settings-overview-popup {
  display: flex;
  align-items: center;
  justify-content: center;

  .popup-container {
    display: flex;
    width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
    max-height: min(var(--ds-size-672), calc(100vh - var(--ds-space-8)));
    flex-direction: column;
  }

  .popup-body {
    overflow: auto;
    padding: 0 var(--ds-space-4) var(--ds-space-4);
  }
}

.settings-overview-popup-copy {
  padding: var(--ds-space-4) 0;
  color: var(--secondary-text-color);
  text-align: center;
}

.settings-overview-balance {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--ds-space-3);
}

.settings-overview-balance {
  margin-bottom: var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  font-size: var(--ds-text-xl-lg);
}

.settings-overview-selected-gift {
  margin: var(--ds-space-4) 0;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  text-align: center;
}

@media(max-width: bp.$mobile-sm) {
  .settings-overview-popup {
    align-items: flex-end;
    padding: 0;

    .popup-container {
      width: 100%;
      max-height: calc(100vh - var(--ds-space-4));
      margin: 0;
      border-radius: var(--ds-radius-xl) var(--ds-radius-xl) 0 0;
    }
  }
}
</style>
