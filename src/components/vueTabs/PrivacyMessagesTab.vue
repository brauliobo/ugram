<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import I18n from '@lib/langPack';
import anchorCallback from '@helpers/dom/anchorCallback';
import liteMode from '@helpers/liteMode';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import Icon from '@components/icon';
import {hideToast, toastNew} from '@components/toast';
import UiIcon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import Range from '@/vue/common/inputs/Range.vue';
import {createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import useObservableSnapshot from '@/vue/composables/useObservableSnapshot';
import {calculateStarsCommissionAndWithdrawalPrice, DEFAULT_STARS_AMOUNT, getStarsRangeState, MessagesPrivacyController, MessagesPrivacyOption, totalStars, totalUnits, unitsToStars} from '@components/vueTabs/privacyMessagesModel';
import {limitsSource} from '@stores/sessionConfig';
import backend, {BACKEND_EVENTS} from '@backend';
import PopupPremium from '@components/popups/premium';

const props = defineProps({
  tab: {type: Object, required: true},
  premium: {type: Boolean, required: false, default: undefined},
  limits: {type: Object, required: false, default: undefined}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const isPremium = ref(props.premium ?? backend.session.peekPremium());
const limitsSnapshot = useObservableSnapshot(limitsSource);
const fetchedLimits = shallowRef(undefined);
const limits = computed(() => props.limits || fetchedLimits.value || limitsSnapshot.value);
const controller = new MessagesPrivacyController({
  isPremium: isPremium.value,
  onSaved: props.tab.onSaved,
  close: () => props.tab.close()
});
const snapshot = ref(controller.getSnapshot());
const languageVersion = ref(0);
const optionCaptionHost = ref();
const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});
const starsRange = computed(() => getStarsRangeState(snapshot.value.draft.stars || DEFAULT_STARS_AMOUNT));
const paidPrice = computed(() => calculateStarsCommissionAndWithdrawalPrice(snapshot.value.draft.stars || DEFAULT_STARS_AMOUNT, limits.value));
const chosenPeersLabel = computed(() => {
  languageVersion.value;
  if(!snapshot.value.draft.chosenPeers.length) return i18nAdapter.t('PrivacySettingsController.AddUsers');
  const users = snapshot.value.draft.chosenPeers.filter((peerId) => peerId.isUser()).length;
  const chats = snapshot.value.draft.chosenPeers.filter((peerId) => peerId.isAnyChat()).length;
  const labels = [
    users ? i18nAdapter.t('Users', [users]) : undefined,
    chats ? i18nAdapter.t('Chats', [chats]) : undefined
  ].filter((label) => !!label);
  return labels.length === 2 ?
    labels[0] + I18n.format('AutoDownloadSettings.LastDelimeter', true) + labels[1] :
    labels[0];
});
const unsubscribeController = controller.subscribe((nextSnapshot) => {
  snapshot.value = nextSnapshot;
});
let saveButton;

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function showPremiumPopup(feature) {
  PopupPremium.show(feature ? {feature} : {});
}

function showPremiumError() {
  toastNew({
    langPackKey: 'PrivacySettings.Messages.PremiumError',
    langPackArguments: [anchorCallback(() => {
      hideToast();
      showPremiumPopup('message_privacy');
    })]
  });
}

function renderOptionCaption() {
  const host = optionCaptionHost.value;
  if(!host || !snapshot.value.ready) return;
  const content = snapshot.value.isPaid ?
    I18n.format('PaidMessages.ChargeForMessagesDescription', false) :
    I18n.format('Privacy.MessagesInfo', false, [anchorCallback(() => showPremiumPopup())]);
  host.replaceChildren(...content);
}

function selectOption(option) {
  if(!controller.setOption(option)) showPremiumError();
}

function setStarsUnits(units) {
  controller.setStars(unitsToStars(Number(units)));
}

function openExceptions() {
  if(!snapshot.value.ready || !snapshot.value.isPaid) return;
  props.tab.openException({
    title: 'PaidMessages.RemoveFee',
    selectedPeerIds: [...snapshot.value.draft.chosenPeers],
    selectedExtras: new Set(),
    onSelected: (peerIds) => controller.setChosenPeers(peerIds)
  });
}

function updateSaveButton() {
  if(!saveButton) return;
  saveButton.classList.toggle('hide', !snapshot.value.hasChanges);
  saveButton.disabled = snapshot.value.saving;
  saveButton.setAttribute('aria-label', t('Save'));
}

async function confirmClose() {
  if(!snapshot.value.hasChanges) return;
  const saveButtonOptions = {langKey: 'Save'};
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription.Privacy',
      button: saveButtonOptions,
      buttons: [
        saveButtonOptions,
        {isCancel: true, langKey: 'Discard'}
      ],
      rejectWithReason: true
    });
  } catch(reason) {
    if(reason === 'closed') throw new Error();
    return;
  }
  await controller.save();
  return true;
}

function animateOpacity(element, from, to, duration) {
  if(!liteMode.isAvailable('animations') || typeof element?.animate !== 'function') return Promise.resolve();
  return element.animate({opacity: [from, to]}, {duration}).finished.catch(() => {});
}

function onPaidEnter(element, done) {
  if(!liteMode.isAvailable('animations') || typeof element?.animate !== 'function') {
    done();
    return;
  }
  void animateOpacity(element, 0, 1, 120).finally(() => done());
}

function onPaidLeave(element, done) {
  if(!liteMode.isAvailable('animations') || typeof element?.animate !== 'function') {
    done();
    return;
  }
  void animateOpacity(element, 1, 0, 120).finally(() => done());
}

i18nAdapter.subscribe(() => {
  languageVersion.value++;
  void nextTick(renderOptionCaption);
}, lifecycle);
subscribeToRootScopeEvent(BACKEND_EVENTS.PREMIUM_TOGGLE, (value) => {
  isPremium.value = value;
  controller.setPremium(value);
}, lifecycle);
watch([
  () => snapshot.value.hasChanges,
  () => snapshot.value.saving,
  () => languageVersion.value
], updateSaveButton, {immediate: true});
watch([
  () => snapshot.value.ready,
  () => snapshot.value.isPaid,
  () => languageVersion.value
], () => void nextTick(renderOptionCaption));

onMounted(() => {
  props.tab.container.classList.add('privacy-tab', 'privacy-messages');
  saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'btn-icon blue';
  saveButton.dataset.testid = 'privacy-messages-save';
  saveButton.append(Icon('check'));
  saveButton.addEventListener('click', () => void controller.save());
  props.tab.header.append(saveButton);
  props.tab.setConfirmationGuard(confirmClose);
  updateSaveButton();
  if(!props.limits) {
    void Promise.resolve(backend.session.getLimits()).then((nextLimits) => {
      if(!lifecycle.disposed) fetchedLimits.value = nextLimits;
    });
  }
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard();
  saveButton?.remove();
  unsubscribeController();
  controller.destroy();
  lifecycle.dispose();
  props.tab.container.classList.remove('privacy-tab', 'privacy-messages');
});
</script>

<template lang="pug">
Stack.privacy-tab-content.privacy-messages-content(
  gap="sm"
  data-testid="privacy-tab-messages"
  :dir="isRTL ? 'rtl' : 'ltr'"
  :aria-busy="!snapshot.ready"
  :data-ready="snapshot.ready ? 'true' : 'false'"
)
  template(v-if="snapshot.ready")
    Section.privacy-messages-options(
      :title="t('PrivacyMessagesTitle')"
      variant="card"
      gap="xs"
      data-testid="privacy-messages-options"
    )
      Row(
        clickable
        :title="t('PrivacySettingsController.Everbody')"
        test-id="privacy-messages-option-everybody"
        role="radio"
        :aria-checked="snapshot.draft.option === MessagesPrivacyOption.Everybody"
        @click="selectOption(MessagesPrivacyOption.Everybody)"
      )
        template(#leading)
          span.privacy-radio-indicator(:class="{'is-checked': snapshot.draft.option === MessagesPrivacyOption.Everybody}" aria-hidden="true")

      Row(
        clickable
        :title="t('Privacy.ContactsAndPremium')"
        test-id="privacy-messages-option-contacts-premium"
        role="radio"
        :aria-checked="snapshot.draft.option === MessagesPrivacyOption.ContactsAndPremium"
        @click="selectOption(MessagesPrivacyOption.ContactsAndPremium)"
      )
        template(#leading)
          span.privacy-radio-indicator(v-if="isPremium" :class="{'is-checked': snapshot.draft.option === MessagesPrivacyOption.ContactsAndPremium}" aria-hidden="true")
          UiIcon(v-else name="premium_lock" size="lg" muted)

      Row(
        clickable
        :title="t('PaidMessages.ChargeForMessages')"
        test-id="privacy-messages-option-paid"
        role="radio"
        :aria-checked="snapshot.draft.option === MessagesPrivacyOption.Paid"
        @click="selectOption(MessagesPrivacyOption.Paid)"
      )
        template(#leading)
          span.privacy-radio-indicator(v-if="isPremium" :class="{'is-checked': snapshot.draft.option === MessagesPrivacyOption.Paid}" aria-hidden="true")
          UiIcon(v-else name="premium_lock" size="lg" muted)

      template(#caption)
        span(ref="optionCaptionHost")

    Transition(
      @enter="onPaidEnter"
      @leave="onPaidLeave"
    )
      Stack.privacy-messages-paid(v-if="snapshot.isPaid" gap="sm" data-testid="privacy-messages-paid")
        Section(
          :title="t('PaidMessages.SetPrice')"
          :caption="t('PaidMessages.SetPriceDescription', [paidPrice.commissionPercents, paidPrice.willReceiveDollars])"
          variant="card"
          gap="md"
          data-testid="privacy-messages-price-section"
        )
          Stack.stars-range(gap="sm" data-testid="privacy-messages-stars-range")
            Stack.stars-range-row(direction="row" align="center" justify="between")
              span.stars-range-limit {{ starsRange.min }}
              span.stars-range-value(data-testid="privacy-messages-stars-value") {{ t('Stars', [numberThousandSplitterForStars(String(snapshot.draft.stars || DEFAULT_STARS_AMOUNT))]) }}
              span.stars-range-limit.is-last {{ numberThousandSplitterForStars(String(totalStars)) }}
            Range(
              :model-value="starsRange.units"
              :min="starsRange.min"
              :max="totalUnits"
              :step="1"
              input-test-id="privacy-messages-stars-input"
              :aria-label="t('PaidMessages.SetPrice')"
              @input="setStarsUnits"
            )

        Section(
          :caption="t('PaidMessages.RemoveFeeDescription')"
          variant="card"
          data-testid="privacy-messages-exceptions"
        )
          Row(
            clickable
            :title="t('PaidMessages.RemoveFee')"
            :value="chosenPeersLabel"
            test-id="privacy-messages-open-exceptions"
            @click="openExceptions"
          )
</template>

<style scoped>
.privacy-radio-indicator {
  --size: var(--ds-space-5-5);
  display: inline-block;
  position: relative;
  box-sizing: border-box;
  flex: 0 0 var(--size);
  width: var(--size);
  height: var(--size);
  border-radius: var(--ds-radius-round);
  border: var(--ds-border-secondary);
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.privacy-radio-indicator::before {
  content: '';
  position: absolute;
  left: var(--ds-pct-50);
  top: var(--ds-pct-50);
  transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50)) scale(0);
  width: var(--ds-space-3);
  height: var(--ds-space-3);
  border-radius: var(--ds-radius-round);
  background: var(--primary-color);
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.privacy-radio-indicator.is-checked {
  border-color: var(--primary-color);
}

.privacy-radio-indicator.is-checked::before {
  transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50)) scale(1);
}

.stars-range {
  padding: var(--ds-space-2) 0;
}

.stars-range-row {
  font-size: var(--ds-text-md);
}

.stars-range-limit {
  flex: 1;
  color: var(--secondary-text-color);
}

.stars-range-limit.is-last {
  text-align: end;
}

.stars-range-value {
  color: var(--primary-color);
  font-weight: var(--ds-weight-medium);
}
</style>
