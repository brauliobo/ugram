<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {IS_MOBILE} from '@environment/userAgent';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createPasscodeLockController, PasscodeMismatchError} from '@components/vueTabs/passcodeLockModel';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import PasscodeInlineSelect from '@components/vueTabs/PasscodeInlineSelect.vue';
import PasscodeShortcutBuilder from '@components/vueTabs/PasscodeShortcutBuilder.vue';
import styles from '@components/sidebarLeft/tabs/passcodeLock/mainTab.module.scss';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';

const props = defineProps({
  actions: {type: Object, required: true},
  confirmDisable: {type: Function, required: false},
  managers: {type: Object, required: false},
  settingsAdapter: {type: null, required: false},
  tab: {type: Object, required: true}
});
const managerAccess = props.managers ? undefined : createManagerAccess();
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const controller = createPasscodeLockController({
  managers: props.managers || {appStateManager: managerAccess.get('appStateManager')},
  settingsAdapter
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const state = shallowRef(controller.getState());
const actionError = ref(false);
const busyAction = ref();
const isSelectOpen = ref(false);
const autoLockRow = ref();
let pendingAction;

const options = computed(() => [
  {value: 0, label: t('PasscodeLock.Disabled')},
  {value: 1, label: t('MinutesShort', [1])},
  {value: 5, label: t('MinutesShort', [5])},
  {value: 10, label: t('MinutesShort', [10])},
  {value: 15, label: t('MinutesShort', [15])},
  {value: 30, label: t('MinutesShort', [30])}
]);
const canShowShortcut = computed(() => !IS_MOBILE && state.value.status === 'ready');
const showSetContent = computed(() => state.value.enabled || busyAction.value === 'disable');

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function setCloseGuard(promise) {
  pendingAction = promise;
  props.tab.setConfirmationGuard?.(() => pendingAction);
}

async function runAction(name, action) {
  if(busyAction.value) return false;
  actionError.value = false;
  busyAction.value = name;
  const promise = Promise.resolve().then(action);
  setCloseGuard(promise);
  try {
    await promise;
    return true;
  } catch(error) {
    console.error(`passcode ${name} error`, error);
    actionError.value = true;
    return false;
  } finally {
    if(!lifecycle.disposed) busyAction.value = undefined;
    pendingAction = undefined;
    props.tab.setConfirmationGuard?.(undefined);
  }
}

function openPasscodeFlow({actionName, action, firstTitle, secondTitle, hint}) {
  if(busyAction.value) return;
  let firstPasscode = '';
  props.tab.openEnterPassword({
    async onSubmit(passcode) {
      firstPasscode = passcode;
      props.tab.openEnterPassword({
        async onSubmit(nextPasscode, finalTab) {
          if(nextPasscode !== firstPasscode) throw new PasscodeMismatchError();
          const completed = await runAction(actionName, () => action(nextPasscode));
          nextPasscode = '';
          firstPasscode = '';
          if(!completed) throw new Error(`Passcode ${actionName} failed`);
          finalTab.finishEnterPassword();
          finalTab.close();
          props.tab.showHint(hint);
        },
        buttonText: 'PasscodeLock.SetPasscode',
        inputLabel: 'PasscodeLock.ReEnterPasscode'
      }, secondTitle);
    },
    buttonText: 'PasscodeLock.Next',
    inputLabel: 'PasscodeLock.EnterAPasscode'
  }, firstTitle);
}

function openEnablePasscode() {
  openPasscodeFlow({
    actionName: 'enable',
    action: props.actions.enablePasscode,
    firstTitle: undefined,
    secondTitle: undefined,
    hint: 'PasscodeLock.PasscodeHasBeenSet'
  });
}

function openChangePasscode() {
  openPasscodeFlow({
    actionName: 'change',
    action: props.actions.changePasscode,
    firstTitle: 'PasscodeLock.EnterANewPasscode',
    secondTitle: 'PasscodeLock.ReEnterPasscode',
    hint: 'PasscodeLock.PasscodeHasBeenChanged'
  });
}

async function requestDisableConfirmation() {
  if(props.confirmDisable) return props.confirmDisable();
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  try {
    await confirmationPopup({
      title: t('PasscodeLock.TurnOff.Title'),
      description: t('PasscodeLock.TurnOff.Description'),
      button: {langKey: 'PasscodeLock.TurnOff', isDanger: true}
    });
    return true;
  } catch{
    return false;
  }
}

async function disablePasscode() {
  if(busyAction.value || !await requestDisableConfirmation() || lifecycle.disposed) return;
  const disabled = await runAction('disable', () => props.actions.disablePasscode());
  if(!disabled || lifecycle.disposed) return;
  props.tab.close();
  props.tab.showHint('PasscodeLock.PasscodeHasBeenDisabled', props.tab.getPrivacyTab());
}

async function saveSetting(name, save) {
  if(busyAction.value) return;
  actionError.value = false;
  try {
    await save();
  } catch(error) {
    console.error(`passcode ${name} error`, error);
    actionError.value = true;
  }
}

function setShortcut(value) {
  void saveSetting('shortcut', () => controller.setLockShortcut(value));
}

function toggleShortcut() {
  void saveSetting('shortcut toggle', () => controller.setLockShortcutEnabled(!state.value.lockShortcutEnabled));
}

function setLockShortcutEnabled(event) {
  void saveSetting('shortcut toggle', () => controller.setLockShortcutEnabled(event.currentTarget.checked));
}

onMounted(() => {
  lifecycle.onDispose(controller.subscribe((nextState) => state.value = nextState));
  i18nAdapter.subscribe(() => ++languageVersion.value, lifecycle);
  void controller.load();
});

onBeforeUnmount(() => {
  pendingAction = undefined;
  props.tab.setConfirmationGuard?.(undefined);
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.passcode-lock-settings(data-testid="passcode-lock-settings" :aria-busy="state.status === 'loading' || !!busyAction")
  .sidebar-left-section-container(v-if="state.status === 'loading'" data-testid="passcode-lock-loading")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Loading') }}
  .sidebar-left-section-container(v-else-if="state.status === 'error'" data-testid="passcode-lock-load-error" role="alert")
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('Error.AnError') }}
  template(v-else-if="!showSetContent")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            PasscodeLottie(name="UtyanPasscode")
            .passcode-description(:class="styles.MainDescription") {{ t('PasscodeLock.Description') }}
            .passcode-space(style="height: var(--ds-space-2)")
            .additional-padding(:class="commonStyles.AdditionalPadding")
              button.btn-primary.btn-color-primary.btn-large(type="button" data-testid="passcode-lock-turn-on" :disabled="!!busyAction" @click="openEnablePasscode") {{ t('PasscodeLock.TurnOn') }}
            .passcode-space(style="height: var(--ds-space-4)")
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('PasscodeLock.Notice') }}
  template(v-else)
    .sidebar-left-section-container(:class="styles.FirstSection" data-testid="passcode-lock-enabled")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .passcode-caption {{ t('PasscodeLock.Description') }}
            .passcode-space(style="height: var(--ds-space-4)")
            .passcode-caption {{ t('PasscodeLock.Notice') }}
            PasscodeLottie(name="UtyanPasscode")
            .passcode-space(style="height: var(--ds-space-4-5)")
            button.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(type="button" data-testid="passcode-lock-turn-off" :disabled="!!busyAction" @click="disablePasscode")
              .row-icon.tgico.lockoff
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.TurnOff.Title') }}
            button.row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(type="button" data-testid="passcode-lock-change" :disabled="!!busyAction" @click="openChangePasscode")
              .row-icon.tgico.key
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.ChangePasscode') }}
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="canShowShortcut") {{ t('PasscodeLock.LockShortcutDescription') }}
    .sidebar-left-section-container(data-testid="passcode-lock-options")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            button.row.row-grid.row-clickable.hover-effect(:class="styles.Row" ref="autoLockRow" type="button" data-testid="passcode-lock-auto-lock" :disabled="!!busyAction" @click="isSelectOpen = true")
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.AutoLock') }}
              .row-right
                PasscodeInlineSelect(:value="state.autoLockTimeoutMins" :options="options" :is-open="isSelectOpen" :parent="autoLockRow" @close="isSelectOpen = false" @change="saveSetting('auto lock', () => controller.setAutoLockTimeout($event))")
            .row.row-grid.row-clickable.hover-effect(v-if="canShowShortcut" role="button" tabindex="0" data-testid="passcode-lock-shortcut-toggle" @click="toggleShortcut" @keydown.enter="toggleShortcut" @keydown.space.prevent="toggleShortcut")
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.EnableLockShortcut') }}
              .row-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" :checked="state.lockShortcutEnabled" :aria-label="t('PasscodeLock.EnableLockShortcut')" @click.stop @change="setLockShortcutEnabled")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            div(:class="[styles.ShortcutBuilderRow, !state.lockShortcutEnabled && styles.collapsed]" data-testid="passcode-lock-shortcut-builder")
              PasscodeShortcutBuilder(:value="state.lockShortcut" target-key="L" @change="setShortcut")
  .sidebar-left-section-caption.sidebar-left-section-content(v-if="actionError" role="alert" data-testid="passcode-lock-action-error") {{ t('Error.AnError') }}
</template>
