<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {IS_MOBILE} from '@environment/userAgent';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess} from '@/vue/adapters';
import type {ManagerAccess} from '@/vue/adapters/managers';
import type {
  PasscodeActionsBridge,
  PasscodeEnterPasswordPayload,
  PasscodeLockController,
  PasscodeLockManagers,
  PasscodeLockTabBridge,
  ShortcutKey
} from '@components/vueTabs/passcodeLockModel';
import {createPasscodeLockController} from '@components/vueTabs/passcodeLockModel';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import PasscodeInlineSelect from '@components/vueTabs/PasscodeInlineSelect.vue';
import PasscodeShortcutBuilder from '@components/vueTabs/PasscodeShortcutBuilder.vue';
import styles from '@components/sidebarLeft/tabs/passcodeLock/mainTab.module.scss';
import commonStyles from '@components/sidebarLeft/tabs/passcodeLock/common.module.scss';

const props = defineProps<{
  tab: PasscodeLockTabBridge,
  passcodeActions: PasscodeActionsBridge,
  managers?: PasscodeLockManagers,
  settingsAdapter?: ReturnType<typeof createAppSettingsAdapter>
}>();

const managerAccess: ManagerAccess | undefined = props.managers ? undefined : createManagerAccess();
const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const controller: PasscodeLockController = createPasscodeLockController({
  managers: props.managers || {appStateManager: managerAccess!.get('appStateManager')},
  settingsAdapter
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const state = shallowRef(controller.getState());
const isDisabling = ref(false);
const isSelectOpen = ref(false);
const autoLockRow = ref<HTMLElement>();

const options = computed(() => [
  {value: 0, label: t('PasscodeLock.Disabled')},
  {value: 1, label: t('MinutesShort', [1])},
  {value: 5, label: t('MinutesShort', [5])},
  {value: 10, label: t('MinutesShort', [10])},
  {value: 15, label: t('MinutesShort', [15])},
  {value: 30, label: t('MinutesShort', [30])}
]);

const canShowShortcut = computed(() => !IS_MOBILE && state.value.status === 'ready');
const showSetContent = computed(() => state.value.enabled || isDisabling.value);

function t(key: LangPackKey, args?: any[]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function openEnablePasscode() {
  const firstStep: PasscodeEnterPasswordPayload = {
    onSubmit: (passcode, otherTab) => {
      props.tab.openEnterPassword({
        onSubmit: async(nextPasscode, finalTab, actions) => {
          if(nextPasscode !== passcode) throw {};
          await actions.enablePasscode(nextPasscode);
          nextPasscode = '';
          props.tab.finishEnterPassword(otherTab);
          otherTab.close();
          props.tab.showHint('PasscodeLock.PasscodeHasBeenSet');
        },
        buttonText: 'PasscodeLock.SetPasscode',
        inputLabel: 'PasscodeLock.ReEnterPasscode'
      });
      passcode = '';
    },
    buttonText: 'PasscodeLock.Next',
    inputLabel: 'PasscodeLock.EnterAPasscode'
  };
  props.tab.openEnterPassword(firstStep);
}

function openChangePasscode() {
  props.tab.openEnterPassword({
    onSubmit: (passcode, otherTab) => {
      props.tab.openEnterPassword({
        onSubmit: async(nextPasscode, finalTab, actions) => {
          if(nextPasscode !== passcode) throw {};
          await actions.changePasscode(nextPasscode);
          nextPasscode = '';
          props.tab.finishEnterPassword(otherTab);
          otherTab.close();
          props.tab.showHint('PasscodeLock.PasscodeHasBeenChanged');
        },
        buttonText: 'PasscodeLock.SetPasscode',
        inputLabel: 'PasscodeLock.ReEnterPasscode'
      }, 'PasscodeLock.ReEnterPasscode');
      passcode = '';
    },
    buttonText: 'PasscodeLock.Next',
    inputLabel: 'PasscodeLock.EnterAPasscode'
  }, 'PasscodeLock.EnterANewPasscode');
}

async function disablePasscode() {
  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(lifecycle.disposed) return;

  try {
    await confirmationPopup({
      title: t('PasscodeLock.TurnOff.Title'),
      description: t('PasscodeLock.TurnOff.Description'),
      button: {langKey: 'PasscodeLock.TurnOff', isDanger: true}
    });
  } catch{
    return;
  }
  isDisabling.value = true;
  const actions = await props.passcodeActions.ready;
  await actions.disablePasscode();
  props.tab.close();
  props.tab.showHint('PasscodeLock.PasscodeHasBeenDisabled', props.tab.getPrivacyTab());
}

function setShortcut(value: ShortcutKey[]) {
  void controller.setLockShortcut(value);
}

function setLockShortcutEnabled(event: Event) {
  controller.setLockShortcutEnabled((event.currentTarget as HTMLInputElement).checked);
}

onMounted(() => {
  controller.subscribe((nextState) => state.value = nextState);
  i18nAdapter.subscribe(() => ++languageVersion.value, lifecycle);
  void controller.load();
});

onBeforeUnmount(() => {
  controller.dispose();
  lifecycle.dispose();
  props.passcodeActions.dispose();
});
</script>

<template lang="pug">
div.passcode-lock-settings(data-testid="passcode-lock-settings")
  template(v-if="state.status === 'ready' && !showSetContent")
    .sidebar-left-section-container
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            PasscodeLottie(name="UtyanPasscode")
            .passcode-description(:class="styles.MainDescription") {{ t('PasscodeLock.Description') }}
            .passcode-space(style="height: .5rem")
            .additional-padding(:class="commonStyles.AdditionalPadding")
              button.btn-primary.btn-color-primary.btn-large(type="button" data-testid="passcode-lock-turn-on" @click="openEnablePasscode") {{ t('PasscodeLock.TurnOn') }}
            .passcode-space(style="height: 1rem")
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('PasscodeLock.Notice') }}
  template(v-else-if="state.status === 'ready'")
    .sidebar-left-section-container(:class="styles.FirstSection" data-testid="passcode-lock-enabled")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .passcode-caption {{ t('PasscodeLock.Description') }}
            .passcode-space(style="height: 1rem")
            .passcode-caption {{ t('PasscodeLock.Notice') }}
            PasscodeLottie(name="UtyanPasscode")
            .passcode-space(style="height: 1.125rem")
            .row.row-clickable.hover-effect(data-testid="passcode-lock-turn-off" @click="disablePasscode")
              .row-icon.tgico.lockoff
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.TurnOff.Title') }}
            .row.row-clickable.hover-effect(data-testid="passcode-lock-change" @click="openChangePasscode")
              .row-icon.tgico.key
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.ChangePasscode') }}
    .sidebar-left-section-caption.sidebar-left-section-content(v-if="canShowShortcut") {{ t('PasscodeLock.LockShortcutDescription') }}
    .sidebar-left-section-container(data-testid="passcode-lock-options")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .row.row-grid.row-clickable.hover-effect(:class="styles.Row" ref="autoLockRow" data-testid="passcode-lock-auto-lock" @click="isSelectOpen = true")
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.AutoLock') }}
              .row-right
                PasscodeInlineSelect(:value="state.autoLockTimeoutMins" :options="options" :is-open="isSelectOpen" :parent="autoLockRow" @close="isSelectOpen = false" @change="controller.setAutoLockTimeout($event)")
            .row.row-grid.row-clickable.hover-effect(v-if="canShowShortcut" data-testid="passcode-lock-shortcut-toggle" @click="controller.setLockShortcutEnabled(!state.lockShortcutEnabled)")
              .row-title-row.row-row
                .row-title {{ t('PasscodeLock.EnableLockShortcut') }}
              .row-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" :checked="state.lockShortcutEnabled" :aria-label="t('PasscodeLock.EnableLockShortcut')" @click.stop @change="setLockShortcutEnabled")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            div(:class="[styles.ShortcutBuilderRow, !state.lockShortcutEnabled && styles.collapsed]" data-testid="passcode-lock-shortcut-builder")
              PasscodeShortcutBuilder(:value="state.lockShortcut" target-key="L" @change="setShortcut")
</template>
