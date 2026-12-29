<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import ButtonIcon from '@components/buttonIcon';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import GroupPermissionsExceptionRow from '@components/vueTabs/GroupPermissionsExceptionRow.vue';
import GroupPermissionsRange from '@components/vueTabs/GroupPermissionsRange.vue';
import {
  BOOSTER_VALUES,
  createGroupPermissionsController,
  SLOW_MODE_VALUES
} from '@components/vueTabs/groupPermissionsModel';
import {
  calculateStarsCommissionAndWithdrawalPrice,
  getStarsRangeState,
  totalUnits,
  unitsToStars
} from '@components/vueTabs/privacyMessagesModel';
import styles from '@components/sidebarLeft/tabs/privacy/messages/starsRangeInput.module.scss';

const props = defineProps({
  actions: {type: Object, required: true},
  events: {type: Object, required: true},
  managers: {type: Object, required: true},
  payload: {type: Object, required: true},
  tab: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef({
  chatId: props.payload.chatId,
  isChannel: false,
  isLoading: true,
  isReady: false,
  isSaving: false,
  hasChanges: false,
  fields: [],
  slowModeSeconds: 0,
  paidMessageStars: 0,
  boostersUnrestrict: undefined,
  exceptions: [],
  exceptionCount: 0,
  exceptionsLoading: false,
  exceptionsComplete: true,
  showBoosters: false,
  showConversion: false,
  appConfig: {},
  error: undefined,
  exceptionsError: undefined
});
const actions = props.actions;
const controller = createGroupPermissionsController({
  chatId: props.payload.chatId,
  managers: props.managers,
  actions,
  events: props.events,
  isAlive: () => props.tab.middleware(),
  close: () => props.tab.close()
});
let saveButton;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function getChecked(event) {
  return event.currentTarget.checked;
}

function getRangeValue(event) {
  return Number(event.currentTarget.value);
}

function durationLabel(seconds, offKey = 'SlowmodeOff') {
  if(!seconds) return t(offKey);
  if(seconds >= 3600) return t('SlowmodeHours', [Math.floor(seconds / 3600)]);
  if(seconds >= 60) return t('SlowmodeMinutes', [Math.floor(seconds / 60)]);
  return t('SlowmodeSeconds', [seconds]);
}

const slowModeLabels = computed(() => SLOW_MODE_VALUES.map((seconds) => durationLabel(seconds)));
const slowModeCaption = computed(() => snapshot.value.slowModeSeconds ?
  t('SlowmodeInfoSelected', [durationLabel(snapshot.value.slowModeSeconds)]) :
  t('SlowmodeInfoOff'));
const boosterLabels = computed(() => BOOSTER_VALUES.map(String));
const exceptionsCaption = computed(() => t(
  snapshot.value.exceptionCount ? 'Permissions.ExceptionsCount' : 'Permissions.NoExceptions',
  [snapshot.value.exceptionCount]
));
const paidStars = computed(() => snapshot.value.paidMessageStars);
const paidEnabled = computed(() => paidStars.value > 0);
const paidRange = computed(() => getStarsRangeState(paidStars.value || 1));
const paidRangeStyle = computed(() => ({
  '--normalized': paidRange.value.normalized,
  '--w': paidRange.value.normalized * 100 + '%'
}));
const paidPrice = computed(() => calculateStarsCommissionAndWithdrawalPrice(
  paidStars.value,
  snapshot.value.appConfig
));
const paidDescription = computed(() => t('PaidMessages.SetPriceGroupDescription', [
  paidPrice.value.commissionPercents,
  paidPrice.value.willReceiveDollars
]));
const errorMessage = computed(() => snapshot.value.error?.message || t('Error'));

function updateSaveButton() {
  if(!saveButton) return;
  saveButton.classList.toggle('appear-zoom--active', snapshot.value.hasChanges);
  saveButton.classList.toggle('hide', !snapshot.value.isReady);
  saveButton.disabled = snapshot.value.isSaving || !snapshot.value.hasChanges;
  saveButton.setAttribute('aria-label', t('Save'));
}

async function save() {
  try {
    await controller.save();
  } catch(_) {}
}

async function confirmOnClose() {
  if(!snapshot.value.hasChanges || snapshot.value.isSaving) return;
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      button: {langKey: 'Save'},
      buttons: [
        {langKey: 'Save'},
        {isCancel: true, langKey: 'Discard'}
      ],
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription.Group',
      rejectWithReason: true
    });
    await controller.save();
  } catch(reason) {
    if(reason !== 'canceled') throw reason;
  }
}

function setPaidEnabled(enabled) {
  controller.setPaidMessageStars(enabled ? paidStars.value || 1 : 0);
}

function setPaidUnits(value) {
  controller.setPaidMessageStars(Math.round(unitsToStars(value)));
}

function setPermission(field, checked) {
  controller.setField(field.key, checked);
}

function togglePermission(field) {
  if(!field.disabled) controller.setField(field.key, !field.checked);
}

function pickException() {
  actions.pickException(snapshot.value.chatId, (peerId) => void controller.openException(peerId));
}

function onScroll() {
  const container = props.tab.scrollable.container;
  if(container.scrollHeight - container.scrollTop - container.clientHeight < 320) {
    void controller.loadMoreExceptions();
  }
}

watch(() => [
  snapshot.value.hasChanges,
  snapshot.value.isReady,
  snapshot.value.isSaving,
  languageVersion.value
], updateSaveButton, {immediate: true});
i18n.subscribe(() => languageVersion.value++, lifecycle);

onMounted(() => {
  props.tab.container.classList.add('edit-peer-container', 'group-permissions-container');
  saveButton = ButtonIcon('check primary appear-zoom', {noRipple: true});
  saveButton.dataset.testid = 'group-permissions-save';
  saveButton.addEventListener('click', () => void save());
  props.tab.header.append(saveButton);
  props.tab.setConfirmationGuard(confirmOnClose);
  props.tab.scrollable.container.addEventListener('scroll', onScroll, {passive: true});
  lifecycle.onDispose(controller.subscribe((nextSnapshot) => {
    snapshot.value = nextSnapshot;
    void nextTick().then(onScroll);
  }));
  void controller.start();
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard();
  props.tab.scrollable.container.removeEventListener('scroll', onScroll);
  controller.dispose();
  saveButton?.remove();
  props.tab.container.classList.remove('edit-peer-container', 'group-permissions-container');
  lifecycle.dispose();
});
</script>

<template lang="pug">
.group-permissions-tab(
  data-testid="group-permissions-tab"
  :data-ready="snapshot.isReady ? 'true' : 'false'"
  :data-chat-id="snapshot.chatId"
  :aria-busy="snapshot.isLoading || snapshot.isSaving"
)
  .group-permissions-state(v-if="snapshot.isLoading" role="status" data-testid="group-permissions-loading") {{ t('Loading') }}
  .group-permissions-state.error(v-else-if="!snapshot.isReady" role="alert" data-testid="group-permissions-load-error")
    p {{ errorMessage }}
    button.btn-primary.btn-control-small(type="button" data-testid="group-permissions-retry" @click="controller.retry()") {{ t('Retry') }}

  template(v-else="")
    .sidebar-left-section-container(data-testid="group-permissions-defaults")
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ChannelPermissionsHeader') }}
          .group-permissions-fields(data-testid="group-permissions-fields")
            .row.row-with-padding.row-with-toggle.group-permissions-field(
              v-for="field in snapshot.fields"
              :key="field.key"
              :class="{'group-permissions-child-field': !!field.parentKey, 'row-clickable': !field.disabled}"
              :data-testid="`group-permissions-field-${field.key}`"
              :title="field.restrictionText ? t(field.restrictionText) : undefined"
              :role="field.isParent ? 'checkbox' : undefined"
              :tabindex="field.isParent && !field.disabled ? 0 : undefined"
              :aria-checked="field.isParent ? field.checked : undefined"
              @click="field.isParent && togglePermission(field)"
              @keydown.enter.prevent="field.isParent && togglePermission(field)"
              @keydown.space.prevent="field.isParent && togglePermission(field)"
            )
              .row-title-row.row-row
                .row-title {{ t(field.text) }}
                label.checkbox-field.checkbox-field-toggle(:class="{'checkbox-field-toggle-restriction': !!field.restrictionText}")
                  input.checkbox-field-input(
                    type="checkbox"
                    :checked="field.checked"
                    :disabled="field.disabled || field.isParent"
                    :aria-label="t(field.text)"
                    @click.stop=""
                    @change="setPermission(field, getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle

    template(v-if="snapshot.isChannel")
      .sidebar-left-section-container(data-testid="group-permissions-paid")
        .sidebar-left-section
          .sidebar-left-section-content
            .row.row-with-padding.row-with-toggle.row-clickable(@click="setPaidEnabled(!paidEnabled)")
              .row-title-row.row-row
                .row-title {{ t('PaidMessages.ChargeForMessages') }}
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    :checked="paidEnabled"
                    :aria-label="t('PaidMessages.ChargeForMessages')"
                    data-testid="group-permissions-paid-toggle"
                    @click.stop=""
                    @change="setPaidEnabled(getChecked($event))"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('PaidMessages.ChargeForGroupMessagesDescription') }}
      .sidebar-left-section-container.overflow-hidden(v-if="paidEnabled" data-testid="group-permissions-paid-price")
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('PaidMessages.SetPrice') }}
            .group-permissions-paid-price(:class="styles.Container" :style="paidRangeStyle")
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
                  :aria-label="t('PaidMessages.SetPrice')"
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
          GroupPermissionsRange(
            :model-value="snapshot.slowModeSeconds"
            :values="SLOW_MODE_VALUES"
            :labels="slowModeLabels"
            :aria-label="t('Slowmode')"
            test-id="group-permissions-slowmode-input"
            @update:model-value="controller.setSlowModeSeconds"
          )
      .sidebar-left-section-caption {{ slowModeCaption }}

    .sidebar-left-section-container.overflow-hidden(v-if="snapshot.showBoosters" data-testid="group-permissions-boosters")
      .sidebar-left-section
        .sidebar-left-section-content
          .row.row-with-padding.row-with-toggle.row-clickable(@click="controller.setBoostersEnabled(!snapshot.boostersUnrestrict)")
            .row-title-row.row-row
              .row-title {{ t('DoNotRestrictBoosters') }}
              label.checkbox-field.checkbox-field-toggle
                input.checkbox-field-input(
                  type="checkbox"
                  :checked="!!snapshot.boostersUnrestrict"
                  :aria-label="t('DoNotRestrictBoosters')"
                  data-testid="group-permissions-boosters-toggle"
                  @click.stop=""
                  @change="controller.setBoostersEnabled(getChecked($event))"
                )
                .checkbox-toggle
                  .checkbox-toggle-circle
          GroupPermissionsRange(
            v-if="snapshot.boostersUnrestrict"
            :model-value="snapshot.boostersUnrestrict"
            :values="BOOSTER_VALUES"
            :labels="boosterLabels"
            :aria-label="t('DoNotRestrictBoosters')"
            test-id="group-permissions-booster-range"
            @update:model-value="controller.setBoostersUnrestrict"
          )
      .sidebar-left-section-caption {{ t(snapshot.boostersUnrestrict ? 'DoNotRestrictBoostersCaptionOn' : 'DoNotRestrictBoostersCaption') }}

    .sidebar-left-section-container(v-if="snapshot.showConversion" data-testid="group-permissions-conversion")
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('BroadcastGroup') }}
          button.row.row-clickable(type="button" data-testid="group-permissions-convert" @click="actions.convertToGigagroup(snapshot.chatId)")
            span.row-title {{ t('BroadcastGroupConvert') }}
      .sidebar-left-section-caption {{ t('BroadcastGroupConvertInfo') }}

    .sidebar-left-section-container(data-testid="group-permissions-exceptions")
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('PrivacyExceptions') }}
          button.row.row-clickable.row-with-padding.row-with-icon.group-permissions-add-exception(
            type="button"
            data-testid="group-permissions-exception-add-button"
            @click="pickException"
          )
            span.row-icon.tgico.tgico-adduser(aria-hidden="true")
            span.row-row
              span.row-title {{ t('ChannelAddException') }}
              span.row-subtitle {{ exceptionsCaption }}
          .chatlist-container.group-permissions-exceptions-list(data-testid="group-permissions-exceptions-list")
            GroupPermissionsExceptionRow(
              v-for="exception in snapshot.exceptions"
              :key="exception.peerId"
              :exception="exception"
              :middleware="tab.middleware"
              @activate="controller.openException"
            )
          .group-permissions-state(v-if="snapshot.exceptionsLoading" role="status" data-testid="group-permissions-exceptions-loading") {{ t('Loading') }}
          .group-permissions-state.error(v-else-if="snapshot.exceptionsError" role="alert" data-testid="group-permissions-exceptions-error")
            button.btn-primary.btn-control-small(type="button" @click="controller.loadMoreExceptions()") {{ t('Retry') }}
  .group-permissions-save-error(v-if="snapshot.isReady && snapshot.error" role="alert" data-testid="group-permissions-save-error") {{ errorMessage }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.group-permissions-state,
.group-permissions-save-error {
  padding: var(--ds-space-4);
  text-align: center;
}

.group-permissions-child-field {
  padding-inline-start: var(--ds-space-12);
}

.group-permissions-add-exception,
.group-permissions-conversion .row {
  width: 100%;
  border: 0;
  text-align: start;
}

.group-permissions-exceptions-list {
  min-height: 0;
}

@media (max-width: bp.$mobile-max) {
  .group-permissions-child-field {
    padding-inline-start: var(--ds-space-10);
  }
}
</style>
