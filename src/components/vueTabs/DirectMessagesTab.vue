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
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import Icon from '@components/icon';
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import staticSwitchStyles from '@components/staticSwitch.module.scss';
import styles from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput.module.scss';
import { calculateStarsCommissionAndWithdrawalPrice, getStarsRangeState, totalStars, totalUnits, unitsToStars } from '@components/vueTabs/privacyMessagesModel';
import { createDirectMessagesDraft, directMessagesDraftHasChanges, getDirectMessagesSaveValues } from '@components/vueTabs/directMessagesModel';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess } from '@/vue/adapters';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    appConfig: { type: Object, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const manager = ((_a = props.managers) === null || _a === void 0 ? void 0 : _a.appChatsManager) || createManagerAccess().get('appChatsManager');
const appConfig = ref(props.appConfig || {});
const languageVersion = ref(0);
const isReady = ref(false);
const isSaving = ref(false);
const enabled = ref(false);
const stars = ref(0);
const initial = ref({ enabled: false, stars: 0 });
let saveButton;
const hasChanges = computed(() => directMessagesDraftHasChanges(initial.value, {
    enabled: enabled.value,
    stars: stars.value
}));
const starsRange = computed(() => getStarsRangeState(stars.value, true));
const starsRangeStyle = computed(() => ({
    '--normalized': starsRange.value.normalized,
    '--w': starsRange.value.normalized * 100 + '%'
}));
const price = computed(() => calculateStarsCommissionAndWithdrawalPrice(stars.value, appConfig.value));
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
function loadSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        const linkedChat = props.payload.chat.linked_monoforum_id ?
            yield Promise.resolve(manager.getChat(props.payload.chat.linked_monoforum_id)) :
            undefined;
        if (lifecycle.disposed)
            return;
        const draft = createDirectMessagesDraft(linkedChat);
        initial.value = draft;
        enabled.value = draft.enabled;
        stars.value = draft.stars;
        isReady.value = true;
    });
}
function saveSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!isReady.value || !hasChanges.value || isSaving.value)
            return;
        isSaving.value = true;
        try {
            const values = getDirectMessagesSaveValues({ enabled: enabled.value, stars: stars.value });
            yield manager.updateChannelPaidMessagesPrice(props.payload.chat.id, values.stars, values.enabled);
            initial.value = { enabled: enabled.value, stars: stars.value };
            props.tab.close();
        }
        finally {
            isSaving.value = false;
        }
    });
}
function confirmClose() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!hasChanges.value)
            return;
        const saveButtonOptions = { langKey: 'Save' };
        try {
            const { default: confirmationPopup } = yield import('@components/confirmationPopup');
            yield confirmationPopup({
                titleLangKey: 'UnsavedChanges',
                descriptionLangKey: 'UnsavedChangesDescription.Channel',
                button: saveButtonOptions,
                buttons: [saveButtonOptions, { isCancel: true, langKey: 'Discard' }],
                rejectWithReason: true
            });
        }
        catch (reason) {
            if (reason === 'closed')
                throw new Error();
            return;
        }
        yield saveSettings();
        return true;
    });
}
function setStarsFromEvent(event) {
    stars.value = Math.round(unitsToStars(event.currentTarget.valueAsNumber));
}
function updateSaveButton() {
    if (!saveButton)
        return;
    saveButton.classList.toggle('hide', !hasChanges.value);
    saveButton.disabled = isSaving.value;
    saveButton.setAttribute('aria-label', t('Save'));
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
watch([hasChanges, isSaving, languageVersion], updateSaveButton, { immediate: true });
onMounted(() => {
    props.tab.container.id = 'channel-direct-messages-container';
    saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'btn-icon blue';
    saveButton.dataset.testid = 'direct-messages-save';
    saveButton.append(Icon('check'));
    saveButton.addEventListener('click', () => void saveSettings());
    props.tab.header.append(saveButton);
    props.tab.setConfirmationGuard(confirmClose);
    updateSaveButton();
    if (!props.appConfig) {
        void import('@lib/apiManagerProxy').then(({ default: apiManagerProxy }) => apiManagerProxy.getAppConfig()).then((config) => {
            if (!lifecycle.disposed)
                appConfig.value = config || {};
        });
    }
    void loadSettings();
});
onBeforeUnmount(() => {
    props.tab.setConfirmationGuard();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    lifecycle.dispose();
});</script>

<template lang="pug">
div.direct-messages-tab(data-testid="direct-messages-tab" :aria-busy="!isReady")
  template(v-if="isReady")
    .sidebar-left-section-container(data-testid="direct-messages-toggle-section")
      .sidebar-left-section
        .sidebar-left-section-content
          .row.no-subtitle.row-clickable.hover-effect(data-testid="direct-messages-toggle" @click="enabled = !enabled")
            .row-title-row.row-row
              .row-title {{ t('ChannelDirectMessages.Settings.SwitchLabel') }}
              .row-title.row-title-right
                div(:class="[staticSwitchStyles.StaticSwitch, enabled ? staticSwitchStyles.checked : '']" :aria-checked="enabled" role="switch")
                  div(:class="staticSwitchStyles.Background")
                  div(:class="staticSwitchStyles.Handle")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('ChannelDirectMessages.Settings.SwitchLabelCaption') }}

    Transition(name="fade")
      .sidebar-left-section-container.overflow-hidden(v-if="enabled" data-testid="direct-messages-price-section")
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('PaidMessages.SetPrice') }}
            div(:class="styles.Container" :style="starsRangeStyle")
              div(:class="styles.Row")
                div(:class="styles.Limit") 0
                div(:class="styles.Value" data-testid="direct-messages-stars-value") {{ t('Stars', [numberThousandSplitterForStars(String(stars))]) }}
                div(:class="[styles.Limit, styles.LimitLast]") {{ numberThousandSplitterForStars(String(totalStars)) }}
              div(:class="styles.InputWrapper")
                input(
                  type="range"
                  min="0"
                  :max="totalUnits"
                  step="1"
                  :value="starsRange.units"
                  data-testid="direct-messages-stars-input"
                  :aria-label="t('PaidMessages.SetPrice')"
                  @input="setStarsFromEvent"
                )
                div(:class="styles.Background")
                div(:class="styles.Thumb")
                div(:class="styles.Progress")
        .sidebar-left-section-caption.sidebar-left-section-content
          | {{ t('PaidMessages.SetPriceChannelDescription', [price.commissionPercents, price.willReceiveDollars]) }}
</template>
