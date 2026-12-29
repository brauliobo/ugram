<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {IS_MOBILE} from '@environment/userAgent';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import {createPasscodeLockController, PasscodeMismatchError} from '@components/vueTabs/passcodeLockModel';
import DsButton from '@/vue/common/DsButton.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import PasscodeInlineSelect from '@components/vueTabs/PasscodeInlineSelect.vue';
import PasscodeShortcutBuilder from '@components/vueTabs/PasscodeShortcutBuilder.vue';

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
DsStack.passcode-lock-settings(gap="sm" data-testid="passcode-lock-settings" :aria-busy="state.status === 'loading' || !!busyAction")
  DsSection(v-if="state.status === 'loading'" variant="plain" data-testid="passcode-lock-loading")
    p.passcode-status-text {{ t('Loading') }}
  DsSection(v-else-if="state.status === 'error'" variant="plain" data-testid="passcode-lock-load-error" role="alert")
    p.passcode-status-text {{ t('Error.AnError') }}
  template(v-else-if="!showSetContent")
    DsSection(variant="card" gap="md" :caption="t('PasscodeLock.Notice')")
      PasscodeLottie(name="UtyanPasscode")
      .passcode-main-description {{ t('PasscodeLock.Description') }}
      .passcode-action-wrap
        DsButton(
          variant="primary"
          size="lg"
          full-width
          :disabled="!!busyAction"
          test-id="passcode-lock-turn-on"
          @click="openEnablePasscode"
        ) {{ t('PasscodeLock.TurnOn') }}
  template(v-else)
    DsSection.passcode-first-section(
      variant="card"
      gap="sm"
      :caption="canShowShortcut ? t('PasscodeLock.LockShortcutDescription') : ''"
      data-testid="passcode-lock-enabled"
    )
      DsStack(gap="md")
        .passcode-caption {{ t('PasscodeLock.Description') }}
        .passcode-caption {{ t('PasscodeLock.Notice') }}
      PasscodeLottie(name="UtyanPasscode")
      DsStack(gap="xs")
        DsRow(
          clickable
          icon="lockoff"
          :title="t('PasscodeLock.TurnOff.Title')"
          :disabled="!!busyAction"
          test-id="passcode-lock-turn-off"
          @click="disablePasscode"
        )
        DsRow(
          clickable
          icon="key"
          :title="t('PasscodeLock.ChangePasscode')"
          :disabled="!!busyAction"
          test-id="passcode-lock-change"
          @click="openChangePasscode"
        )
    DsSection(variant="card" gap="xs" data-testid="passcode-lock-options")
      .passcode-auto-lock-host(ref="autoLockRow")
        DsRow(
          clickable
          :title="t('PasscodeLock.AutoLock')"
          :disabled="!!busyAction"
          test-id="passcode-lock-auto-lock"
          @click="isSelectOpen = true"
        )
          template(#trailing)
            PasscodeInlineSelect(
              :value="state.autoLockTimeoutMins"
              :options="options"
              :is-open="isSelectOpen"
              :parent="autoLockRow"
              @close="isSelectOpen = false"
              @change="saveSetting('auto lock', () => controller.setAutoLockTimeout($event))"
            )
      .row.row-grid.row-clickable.hover-effect(
        v-if="canShowShortcut"
        role="button"
        tabindex="0"
        data-testid="passcode-lock-shortcut-toggle"
        @click="toggleShortcut"
        @keydown.enter="toggleShortcut"
        @keydown.space.prevent="toggleShortcut"
      )
        .row-title-row.row-row
          .row-title {{ t('PasscodeLock.EnableLockShortcut') }}
        .row-right
          label.checkbox-field.checkbox-field-toggle
            input.checkbox-field-input(
              type="checkbox"
              :checked="state.lockShortcutEnabled"
              :aria-label="t('PasscodeLock.EnableLockShortcut')"
              @click.stop
              @change="setLockShortcutEnabled"
            )
            .checkbox-toggle
              .checkbox-toggle-circle
      .passcode-shortcut-builder-row(:class="{'is-collapsed': !state.lockShortcutEnabled}" data-testid="passcode-lock-shortcut-builder")
        PasscodeShortcutBuilder(:value="state.lockShortcut" target-key="L" @change="setShortcut")
  p.passcode-status-text(v-if="actionError" role="alert" data-testid="passcode-lock-action-error") {{ t('Error.AnError') }}
</template>

<style scoped>
.passcode-status-text {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
}

.passcode-main-description {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-relaxed);
  text-align: center;
  padding: var(--ds-space-4);
}

.passcode-action-wrap {
  padding: 0 var(--ds-space-4) var(--ds-space-4);
}

.passcode-shortcut-builder-row {
  height: var(--ds-space-12);
  padding: 0 var(--ds-space-4);
  overflow: hidden;
  transition: opacity var(--ds-duration-xs), height var(--ds-duration-md) ease-out;
}

.passcode-shortcut-builder-row.is-collapsed {
  height: 0;
  opacity: 0;
}
</style>
