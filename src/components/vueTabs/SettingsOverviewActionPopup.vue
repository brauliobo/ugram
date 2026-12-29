<script setup vapor>
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import appNavigationController from '@components/appNavigationController';
import {getIconContent} from '@components/icon';
import {getOverlayRoot} from '@helpers/appWindow';
import overlayCounter from '@helpers/overlayCounter';
import paymentsWrapCurrencyAmount from '@helpers/paymentsWrapCurrencyAmount';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  openExternal: {type: Function, required: true},
  rtl: {type: Boolean, default: false},
  t: {type: Function, required: true}
});
const state = ref(props.controller.getSnapshot());
const recipientQuery = ref('');
const dialog = ref();
const overlayRoot = getOverlayRoot();
let restoreFocus;
let navigationItem;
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
    props.openExternal(plan.botUrl);
    close();
  }
}

watch(() => state.value.view, async(view, previous) => {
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
      :aria-busy="state.loading || state.busy ? 'true' : 'false'"
      :aria-label="title"
    )
      .popup-header
        button.popup-close.settings-overview-popup-back(
          v-if="canGoBack"
          type="button"
          :aria-label="t('Back')"
          @click="controller.back()"
        )
          span.tgico {{ getIconContent('back') }}
        button.popup-close(
          v-else=""
          type="button"
          :aria-label="t('Close')"
          @click="close"
        )
          span.tgico {{ getIconContent('close') }}
        .popup-title {{ title }}
      .popup-body
        .settings-overview-popup-error(v-if="state.error" role="alert") {{ state.error }}
        .settings-overview-popup-loading(v-if="state.loading" role="status") {{ t('Loading') }}

        .settings-overview-premium(v-if="state.view === 'premium' && !state.loading")
          p.settings-overview-popup-copy(v-if="state.premiumActive") {{ t('TelegramPremiumSubscribedSubtitle') }}
          p.settings-overview-popup-copy(v-else="") {{ t('Premium.Boarding.Info') }}
          template(v-if="!state.premiumActive")
            button.settings-overview-option(
              v-for="plan in state.premiumPlans"
              :key="plan.months"
              type="button"
              :data-testid="`settings-premium-plan-${plan.months}`"
              @click="openPlan(plan)"
            )
              span {{ plan.months }} {{ t('Months') }}
              strong {{ paymentsWrapCurrencyAmount(plan.amount, plan.currency, false, true, true) }}

        .settings-overview-wallet(v-if="state.view === 'wallet'")
          .settings-overview-balance(data-testid="settings-wallet-balance")
            span {{ t('StarsBalance') }}
            strong {{ state.walletBalance }}
          .settings-overview-history(v-if="state.history.length" data-testid="settings-wallet-history")
            .settings-overview-transaction(v-for="transaction in state.history" :key="transaction.id")
              span {{ transaction.title }}
              strong(:class="{incoming: transaction.incoming}") {{ transaction.incoming ? '+' : '' }}{{ transaction.amount }}
          .settings-overview-empty(v-else-if="!state.loading") {{ t('NoResult') }}
          button.btn-primary.btn-transparent.primary(
            v-if="state.historyOffset"
            type="button"
            data-testid="settings-wallet-load-more"
            :disabled="state.loading"
            @click="controller.loadMoreHistory()"
          ) {{ t('ShowMore') }}

        .settings-overview-recipients(v-if="state.view === 'gift-recipients'")
          StandardSearchInput(
            :model-value="recipientQuery"
            input-test-id="settings-gift-recipient-search"
            :aria-label="t('Search')"
            :placeholder="t('Search')"
            @update:model-value="(value) => { recipientQuery = value; controller.searchRecipients(value); }"
          )
          button.settings-overview-option(
            v-for="recipient in state.recipients"
            :key="recipient.id"
            type="button"
            :data-testid="`settings-gift-recipient-${recipient.id}`"
            @click="controller.selectRecipient(recipient)"
          )
            span
              strong {{ recipient.name }}
              small(v-if="recipient.username") {{ recipient.username }}

        .settings-overview-gifts(v-if="state.view === 'gift-options' && !state.loading")
          .settings-overview-empty(v-if="!state.premiumOptions.length && !state.giftOptions.length") {{ t('GiftRecipientDoesNotAccept') }}
          button.settings-overview-option(
            v-for="gift in [...state.premiumOptions, ...state.giftOptions]"
            :key="gift.id"
            type="button"
            :data-testid="`settings-gift-option-${gift.id}`"
            @click="controller.selectGift(gift)"
          )
            span
              strong {{ gift.title }}
              small(v-if="gift.available !== undefined") {{ gift.available }} {{ t('StarGiftLimitedLeft') }}
            strong(v-if="gift.stars !== undefined") ★ {{ gift.stars }}

        .settings-overview-gift-confirm(v-if="state.view === 'gift-confirm'")
          p {{ t('StarGiftSendGift') }} — {{ state.selectedRecipient.name }}
          .settings-overview-selected-gift {{ state.selectedGift.title }}
          button.btn-primary.settings-overview-send-gift(
            type="button"
            data-testid="settings-gift-send"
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

.settings-overview-popup-error {
  margin-bottom: var(--ds-space-3);
  color: var(--danger-color);
}

.settings-overview-popup-loading,
.settings-overview-empty,
.settings-overview-popup-copy {
  padding: var(--ds-space-4) 0;
  color: var(--secondary-text-color);
  text-align: center;
}

.settings-overview-option {
  display: flex;
  width: 100%;
  min-height: var(--ds-space-14);
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-4);
  border: 0;
  border-radius: var(--ds-radius-lg);
  background: transparent;
  color: var(--primary-text-color);
  padding: var(--ds-space-3);
  text-align: start;

  &:hover,
  &:focus-visible {
    background: var(--light-filled-secondary-text-color);
  }

  span,
  small {
    display: block;
  }

  small {
    color: var(--secondary-text-color);
  }
}

.settings-overview-balance,
.settings-overview-transaction {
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

.settings-overview-transaction + .settings-overview-transaction {
  border-top: var(--ds-border);
}

.settings-overview-transaction .incoming {
  color: var(--success-color);
}

.settings-overview-recipients .input-field-input {
  width: 100%;
  margin-bottom: var(--ds-space-2);
}

.settings-overview-selected-gift {
  margin: var(--ds-space-4) 0;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  text-align: center;
}

.settings-overview-send-gift {
  width: 100%;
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
