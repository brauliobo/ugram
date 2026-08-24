<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { numberThousandSplitterForStars } from '@helpers/number/numberThousandSplitter';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { calculateStarsCommissionAndWithdrawalPrice, getStarsRangeState, totalUnits, unitsToStars } from '@components/vueTabs/privacyMessagesModel';
import { createGroupPermissionsController } from '@components/vueTabs/groupPermissionsModel';
import styles from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput.module.scss';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: false },
    bridges: { type: Object, required: false },
    openPermissions: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
    chatId: props.payload.chatId,
    isChannel: false,
    isReady: false,
    isSaving: false,
    hasChanges: false,
    slowModeSeconds: 0,
    paidMessageStars: 0,
    exceptionCount: 0,
    showBoosters: false,
    showConversion: false
});
const permissionsHost = ref();
const slowModeHost = ref();
const boostersHost = ref();
const exceptionsAddHost = ref();
const exceptionsListHost = ref();
const appConfig = ref({});
let saveButton;
const managers = props.managers || {
    appChatsManager: props.tab.managers.appChatsManager,
    appProfileManager: props.tab.managers.appProfileManager,
    getAppConfig: () => props.tab.managers.apiManager.getConfig()
};
let bridges = props.bridges;
let controller;
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
}
const slowModeLabel = computed(() => {
    languageVersion.value;
    const seconds = snapshot.value.slowModeSeconds;
    if (!seconds)
        return t('SlowmodeInfoOff');
    if (seconds >= 3600)
        return t('SlowmodeHours', [Math.floor(seconds / 3600)]);
    if (seconds >= 60)
        return t('SlowmodeMinutes', [Math.floor(seconds / 60)]);
    return t('SlowmodeSeconds', [seconds]);
});
const paidStars = computed(() => snapshot.value.paidMessageStars);
const paidEnabled = computed(() => paidStars.value > 0);
const paidRange = computed(() => getStarsRangeState(paidStars.value || 1));
const paidRangeStyle = computed(() => ({
    '--normalized': paidRange.value.normalized,
    '--w': paidRange.value.normalized * 100 + '%'
}));
const paidPrice = computed(() => calculateStarsCommissionAndWithdrawalPrice(paidStars.value, appConfig.value));
const paidDescription = computed(() => t('PaidMessages.SetPriceGroupDescription', [
    paidPrice.value.commissionPercents,
    paidPrice.value.willReceiveDollars
]));
function setPaidEnabled(enabled) {
    controller === null || controller === void 0 ? void 0 : controller.setPaidMessageStars(enabled ? paidStars.value || 1 : 0);
}
function setPaidUnits(value) {
    controller === null || controller === void 0 ? void 0 : controller.setPaidMessageStars(Math.round(unitsToStars(value)));
}
function getChecked(event) {
    return event.target.checked;
}
function getRangeValue(event) {
    return Number(event.target.value);
}
function setBoostersEnabled(enabled) {
    controller === null || controller === void 0 ? void 0 : controller.setBoostersEnabled(enabled);
}
function updateSaveButton() {
    if (!saveButton)
        return;
    saveButton.classList.toggle('appear-zoom--active', snapshot.value.hasChanges);
    saveButton.classList.toggle('hide', !snapshot.value.isReady);
    saveButton.toggleAttribute('disabled', snapshot.value.isSaving || !snapshot.value.hasChanges);
    saveButton.setAttribute('aria-label', t('Save'));
}
function save() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            yield (controller === null || controller === void 0 ? void 0 : controller.save());
        }
        catch (error) {
            console.error('group permissions save error', error);
        }
    });
}
function confirmOnClose() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!snapshot.value.hasChanges || snapshot.value.isSaving)
            return;
        try {
            const { default: confirmationPopup } = yield import('@components/confirmationPopup');
            yield confirmationPopup({
                button: { langKey: 'Save' },
                buttons: [
                    { langKey: 'Save' },
                    { isCancel: true, langKey: 'Discard' }
                ],
                titleLangKey: 'UnsavedChanges',
                descriptionLangKey: 'UnsavedChangesDescription.Group',
                rejectWithReason: true
            });
            yield (controller === null || controller === void 0 ? void 0 : controller.save());
        }
        catch (reason) {
            if (reason !== 'canceled')
                throw reason;
        }
    });
}
watch(() => [snapshot.value.hasChanges, snapshot.value.isReady, snapshot.value.isSaving, languageVersion.value], updateSaveButton, { immediate: true });
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    if (!bridges) {
        const module = yield import('@components/vueTabs/groupPermissionsBridges');
        bridges = module.createGroupPermissionsBridges(props.tab, managers);
    }
    controller = createGroupPermissionsController({
        tab: props.tab,
        payload: props.payload,
        managers,
        bridges,
        openPermissions: (chatId, participant) => {
            if (props.openPermissions)
                props.openPermissions(chatId, participant);
            else
                void import('@components/solidJsTabs/tabs').then(({ openUserPermissionsTab }) => {
                    openUserPermissionsTab(props.tab.slider, chatId, participant);
                });
        },
        close: () => props.tab.close()
    });
    props.tab.container.classList.add('edit-peer-container', 'group-permissions-container');
    saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'btn-icon blue primary appear-zoom';
    saveButton.textContent = '✓';
    saveButton.dataset.testid = 'group-permissions-save';
    saveButton.addEventListener('click', () => void save());
    props.tab.header.append(saveButton);
    props.tab.setConfirmationGuard(confirmOnClose);
    const unsubscribe = controller.subscribe((nextSnapshot) => {
        snapshot.value = nextSnapshot;
    });
    lifecycle.onDispose(unsubscribe);
    void Promise.resolve(managers.getAppConfig()).then((config) => {
        appConfig.value = config;
    });
    void controller.start({
        permissions: permissionsHost.value,
        slowMode: slowModeHost.value,
        boosters: boostersHost.value,
        exceptionsAdd: exceptionsAddHost.value,
        exceptionsList: exceptionsListHost.value
    });
}));
onBeforeUnmount(() => {
    props.tab.setConfirmationGuard();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    props.tab.container.classList.remove('edit-peer-container', 'group-permissions-container');
    lifecycle.dispose();
});</script>

<template lang="pug">
div.group-permissions-tab(
  data-testid="group-permissions-tab"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
)
  .sidebar-left-section-container(data-testid="group-permissions-defaults")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('ChannelPermissions') }}
        div(ref="permissionsHost" data-testid="group-permissions-fields")

  .sidebar-left-section-container(v-if="snapshot.isChannel" data-testid="group-permissions-paid")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('PaidMessages.ChargeForMessages') }}
        .row.row-with-padding.row-with-toggle.row-clickable(@click="setPaidEnabled(!paidEnabled)")
          .row-title-row.row-row
            .row-title {{ t('PaidMessages.ChargeForMessages') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(
                type="checkbox"
                :checked="paidEnabled"
                data-testid="group-permissions-paid-toggle"
                @click.stop
                @change="setPaidEnabled(getChecked($event))"
              )
              .checkbox-toggle
                .checkbox-toggle-circle
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('PaidMessages.ChargeForGroupMessagesDescription') }}
        .group-permissions-paid-price(v-if="paidEnabled" :class="styles.Container" :style="paidRangeStyle" data-testid="group-permissions-paid-price")
          .group-permissions-paid-price-row(:class="styles.Row")
            span(:class="styles.Limit") 1
            span(:class="styles.Value") {{ t('Stars', [numberThousandSplitterForStars(paidStars)]) }}
            span(:class="[styles.Limit, styles.LimitLast]") {{ numberThousandSplitterForStars(10000) }}
          .group-permissions-paid-price-input(:class="styles.InputWrapper")
            input(
              type="range"
              min="1"
              :max="totalUnits"
              step="1"
              :value="paidRange.units"
              data-testid="group-permissions-paid-range"
              @input="setPaidUnits(getRangeValue($event))"
            )
            div(:class="styles.Background")
            div(:class="styles.Thumb")
            div(:class="styles.Progress" :style="paidRangeStyle")
          .sidebar-left-section-caption {{ paidDescription }}

  .sidebar-left-section-container(data-testid="group-permissions-slowmode")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('Slowmode') }}
        div(ref="slowModeHost" data-testid="group-permissions-slowmode-range")
      .sidebar-left-section-caption {{ slowModeLabel }}

  .sidebar-left-section-container(v-show="snapshot.isChannel && snapshot.showBoosters" data-testid="group-permissions-boosters")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('DoNotRestrictBoosters') }}
        .row.row-with-padding.row-with-toggle.row-clickable(@click="setBoostersEnabled(!snapshot.boostersUnrestrict)")
          .row-title-row.row-row
            .row-title {{ t('DoNotRestrictBoosters') }}
            label.checkbox-field.checkbox-field-toggle
              input.checkbox-field-input(
                type="checkbox"
                :checked="!!snapshot.boostersUnrestrict"
                data-testid="group-permissions-boosters-toggle"
                @click.stop
                @change="setBoostersEnabled(getChecked($event))"
              )
              .checkbox-toggle
                .checkbox-toggle-circle
        div(ref="boostersHost" data-testid="group-permissions-boosters-range")

  .sidebar-left-section-container(v-if="snapshot.showConversion" data-testid="group-permissions-conversion")
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable(type="button" data-testid="group-permissions-convert" @click="bridges?.convertToGigagroup(snapshot.chatId)")
          span.row-title {{ t('BroadcastGroupConvert') }}
    .sidebar-left-section-caption {{ t('BroadcastGroupConvertInfo') }}

  .sidebar-left-section-container(data-testid="group-permissions-exceptions")
    .sidebar-left-section
      .sidebar-left-section-content
        .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyExceptions') }}
        div(ref="exceptionsAddHost" data-testid="group-permissions-exceptions-add")
        div.chatlist-container(ref="exceptionsListHost" data-testid="group-permissions-exceptions-list")
      .sidebar-left-section-caption {{ t(snapshot.exceptionCount ? 'Permissions.ExceptionsCount' : 'Permissions.NoExceptions', [snapshot.exceptionCount]) }}
</template>
