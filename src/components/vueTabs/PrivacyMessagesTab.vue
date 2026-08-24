<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var _a;
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import I18n from '@lib/langPack';
import anchorCallback from '@helpers/dom/anchorCallback';
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { getIconContent, default as Icon } from '@components/icon';
import { hideToast, toastNew } from '@components/toast';
import staticRadioStyles from '@components/staticRadio.module.scss';
import styles from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput.module.scss';
import { createAdapterLifecycle, createI18nAdapter, subscribeToRootScopeEvent } from '@/vue/adapters';
import rootScope from '@lib/rootScope';
import { calculateStarsCommissionAndWithdrawalPrice, DEFAULT_STARS_AMOUNT, getStarsRangeState, MessagesPrivacyController, MessagesPrivacyOption, totalStars, totalUnits, unitsToStars } from '@components/vueTabs/privacyMessagesModel';
import { createMessagesPrivacyManagers } from '@components/vueTabs/privacyMessagesController';
const props = defineProps({
    tab: { type: Object, required: true },
    managers: { type: Object, required: false, default: undefined },
    premium: { type: Boolean, required: false, default: undefined },
    appConfig: { type: Object, required: false, default: undefined }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managers = props.managers || createMessagesPrivacyManagers();
const isPremium = ref((_a = props.premium) !== null && _a !== void 0 ? _a : rootScope.getPremium());
const appConfig = shallowRef(props.appConfig || {});
const controller = new MessagesPrivacyController({
    managers,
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
const starsRangeStyle = computed(() => ({
    '--normalized': starsRange.value.normalized,
    '--w': starsRange.value.normalized * 100 + '%'
}));
const paidPrice = computed(() => calculateStarsCommissionAndWithdrawalPrice(snapshot.value.draft.stars || DEFAULT_STARS_AMOUNT, appConfig.value));
const chosenPeersLabel = computed(() => {
    languageVersion.value;
    if (!snapshot.value.draft.chosenPeers.length)
        return i18nAdapter.t('PrivacySettingsController.AddUsers');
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
    void import('@components/popups/premium').then(({ default: PopupPremium }) => {
        PopupPremium.show(feature ? { feature } : {});
    });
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
    if (!host || !snapshot.value.ready)
        return;
    const content = snapshot.value.isPaid ?
        I18n.format('PaidMessages.ChargeForMessagesDescription', false) :
        I18n.format('Privacy.MessagesInfo', false, [anchorCallback(() => showPremiumPopup())]);
    host.replaceChildren(...content);
}
function selectOption(option) {
    if (!controller.setOption(option))
        showPremiumError();
}
function setStarsFromEvent(event) {
    const units = event.currentTarget.valueAsNumber;
    controller.setStars(unitsToStars(units));
}
function openExceptions() {
    if (!snapshot.value.ready || !snapshot.value.isPaid)
        return;
    props.tab.openException({
        title: 'PaidMessages.RemoveFee',
        selectedPeerIds: [...snapshot.value.draft.chosenPeers],
        selectedExtras: new Set,
        onSelected: (peerIds) => controller.setChosenPeers(peerIds)
    });
}
function updateSaveButton() {
    if (!saveButton)
        return;
    saveButton.classList.toggle('hide', !snapshot.value.hasChanges);
    saveButton.disabled = snapshot.value.saving;
    saveButton.setAttribute('aria-label', t('Save'));
}
function confirmClose() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!snapshot.value.hasChanges)
            return;
        const saveButtonOptions = { langKey: 'Save' };
        try {
            const { default: confirmationPopup } = yield import('@components/confirmationPopup');
            yield confirmationPopup({
                titleLangKey: 'UnsavedChanges',
                descriptionLangKey: 'UnsavedChangesDescription.Privacy',
                button: saveButtonOptions,
                buttons: [
                    saveButtonOptions,
                    { isCancel: true, langKey: 'Discard' }
                ],
                rejectWithReason: true
            });
        }
        catch (reason) {
            const rejectReason = reason;
            if (rejectReason === 'closed')
                throw new Error();
            return;
        }
        yield controller.save();
        return true;
    });
}
function animateOpacity(element, from, to, duration) {
    return element.animate({ opacity: [from, to] }, { duration }).finished.then(() => { });
}
function onPaidEnter(element, done) {
    element.animate({ opacity: [0, 1] }, { duration: 120 }).finished.then(() => done());
}
function onPaidLeave(element, done) {
    void animateOpacity(element, 1, 0, 120).then(() => done());
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
    void nextTick(renderOptionCaption);
}, lifecycle);
subscribeToRootScopeEvent('premium_toggle', (value) => {
    isPremium.value = value;
    controller.setPremium(value);
}, lifecycle);
watch([
    () => snapshot.value.hasChanges,
    () => snapshot.value.saving,
    () => languageVersion.value
], updateSaveButton, { immediate: true });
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
    if (!props.appConfig && managers.getAppConfig) {
        void Promise.resolve(managers.getAppConfig()).then((nextConfig) => {
            if (!lifecycle.disposed)
                appConfig.value = nextConfig || {};
        });
    }
});
onBeforeUnmount(() => {
    props.tab.setConfirmationGuard();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    unsubscribeController();
    controller.destroy();
    lifecycle.dispose();
    props.tab.container.classList.remove('privacy-tab', 'privacy-messages');
});</script>

<template lang="pug">
div.privacy-tab-content.privacy-messages-content(
  data-testid="privacy-tab-messages"
  :dir="isRTL ? 'rtl' : 'ltr'"
  :aria-busy="!snapshot.ready"
  :data-ready="snapshot.ready ? 'true' : 'false'"
)
  template(v-if="snapshot.ready")
    .sidebar-left-section-container.privacy-messages-options(data-testid="privacy-messages-options")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyMessagesTitle') }}
            .row.no-subtitle.row-clickable.hover-effect(
              data-testid="privacy-messages-option-everybody"
              role="radio"
              :aria-checked="snapshot.draft.option === MessagesPrivacyOption.Everybody"
              @click="selectOption(MessagesPrivacyOption.Everybody)"
            )
              span(:class="[staticRadioStyles.Radio, staticRadioStyles.floating, staticRadioStyles.checked]" v-if="snapshot.draft.option === MessagesPrivacyOption.Everybody")
              span(:class="[staticRadioStyles.Radio, staticRadioStyles.floating]" v-else)
              .row-title-row.row-row
                .row-title {{ t('PrivacySettingsController.Everbody') }}

            .row.no-subtitle.row-clickable.hover-effect(
              :class="{'row-with-icon': !isPremium}"
              data-testid="privacy-messages-option-contacts-premium"
              role="radio"
              :aria-checked="snapshot.draft.option === MessagesPrivacyOption.ContactsAndPremium"
              @click="selectOption(MessagesPrivacyOption.ContactsAndPremium)"
            )
              span(:class="[staticRadioStyles.Radio, staticRadioStyles.floating, staticRadioStyles.checked]" v-if="isPremium && snapshot.draft.option === MessagesPrivacyOption.ContactsAndPremium")
              span(:class="[staticRadioStyles.Radio, staticRadioStyles.floating]" v-else-if="isPremium")
              span.row-icon.tgico.tgico-premium_lock(v-else) {{ getIconContent('premium_lock') }}
              .row-title-row.row-row
                .row-title {{ t('Privacy.ContactsAndPremium') }}

            .row.no-subtitle.row-clickable.hover-effect(
              :class="{'row-with-icon': !isPremium}"
              data-testid="privacy-messages-option-paid"
              role="radio"
              :aria-checked="snapshot.draft.option === MessagesPrivacyOption.Paid"
              @click="selectOption(MessagesPrivacyOption.Paid)"
            )
              span(:class="[staticRadioStyles.Radio, staticRadioStyles.floating, staticRadioStyles.checked]" v-if="isPremium && snapshot.draft.option === MessagesPrivacyOption.Paid")
              span(:class="[staticRadioStyles.Radio, staticRadioStyles.floating]" v-else-if="isPremium")
              span.row-icon.tgico.tgico-premium_lock(v-else) {{ getIconContent('premium_lock') }}
              .row-title-row.row-row
                .row-title {{ t('PaidMessages.ChargeForMessages') }}
      .sidebar-left-section-caption.sidebar-left-section-content(ref="optionCaptionHost")

    Transition(
      @enter="onPaidEnter"
      @leave="onPaidLeave"
    )
      .privacy-messages-paid(v-if="snapshot.isPaid" data-testid="privacy-messages-paid")
        .sidebar-left-section-container(data-testid="privacy-messages-price-section")
          .sidebar-left
            .sidebar-left-section
              .sidebar-left-section-content
                .sidebar-left-h2.sidebar-left-section-name {{ t('PaidMessages.SetPrice') }}
                div(:class="styles.Container" data-testid="privacy-messages-stars-range" :style="starsRangeStyle")
                  div(:class="styles.Row")
                    div(:class="styles.Limit") {{ starsRange.min }}
                    div(:class="styles.Value" data-testid="privacy-messages-stars-value") {{ t('Stars', [numberThousandSplitterForStars(String(snapshot.draft.stars || DEFAULT_STARS_AMOUNT))]) }}
                    div(:class="[styles.Limit, styles.LimitLast]") {{ numberThousandSplitterForStars(String(totalStars)) }}
                  div(:class="styles.InputWrapper")
                    input(
                      type="range"
                      :min="starsRange.min"
                      :max="totalUnits"
                      step="1"
                      :value="starsRange.units"
                      data-testid="privacy-messages-stars-input"
                      :aria-label="t('PaidMessages.SetPrice')"
                      @input="setStarsFromEvent"
                    )
                    div(:class="styles.Background")
                    div(:class="styles.Thumb")
                    div(:class="styles.Progress")
          .sidebar-left-section-caption.sidebar-left-section-content {{ t('PaidMessages.SetPriceDescription', [paidPrice.commissionPercents, paidPrice.willReceiveDollars]) }}

        .sidebar-left-section-container(data-testid="privacy-messages-exceptions")
          .sidebar-left
            .sidebar-left-section
              .sidebar-left-section-content
                .row.no-subtitle.row-clickable.hover-effect(
                  data-testid="privacy-messages-open-exceptions"
                  @click="openExceptions"
                )
                  .row-title-row.row-row
                    .row-title {{ t('PaidMessages.RemoveFee') }}
                    .row-title.row-title-right
                      span.primary {{ chosenPeersLabel }}
          .sidebar-left-section-caption.sidebar-left-section-content {{ t('PaidMessages.RemoveFeeDescription') }}
</template>
