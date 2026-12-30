<script setup>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import {IS_APPLE} from '@environment/userAgent';
import {formatShortcutCombo, getNewLineKeys, getPasscodeLockKeys, KEYBOARD_SHORTCUT_SECTIONS} from '@components/vueTabs/keyboardShortcutsModel';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import useAppState from '@/vue/composables/useAppState';
import DsRow from '@/vue/common/DsRow.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';

const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const {snapshot: appState} = useAppState();
const passcodeKeys = computed(() => getPasscodeLockKeys(appState.value.settings?.passcode));

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());

const sendShortcut = computed(() => settings.value.sendShortcut || 'enter');
const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function getRowCombos(row) {
  if(row.kind === 'newLine') return [getNewLineKeys(sendShortcut.value)];
  if(row.kind === 'passcode') return passcodeKeys.value ? [passcodeKeys.value] : [];
  return row.combos || [];
}

function getRowHint(row) {
  return row.kind === 'passcode' && passcodeKeys.value ? undefined : row.hint;
}

function setSendShortcut(value) {
  void settingsAdapter.setPath(['sendShortcut'], value);
  settings.value = settingsAdapter.getSnapshot();
}

const SEND_SHORTCUT_OPTIONS = [
  {value: 'enter', combo: ['enter']},
  {value: 'ctrlEnter', combo: ['ctrl', 'enter']}
];
const sendShortcutOptions = computed(() => SEND_SHORTCUT_OPTIONS.map((option) => ({
  value: option.value,
  label: formatShortcutCombo(option.combo, IS_APPLE)
})));
</script>

<template lang="pug">
DsStack.keyboard-shortcuts(gap="sm" data-testid="keyboard-shortcuts" :dir="isRTL ? 'rtl' : 'ltr'")
  DsSection(
    v-for="section in KEYBOARD_SHORTCUT_SECTIONS"
    :key="section.id"
    :title="t(section.name)"
    :caption="section.caption ? t(section.caption) : ''"
    variant="card"
    gap="xs"
    :data-testid="'keyboard-shortcuts-section-' + section.id"
  )
    template(v-for="row in section.rows" :key="row.id")
      DsRow(
        v-if="row.kind === 'send'"
        :title="t(row.action)"
        :test-id="'keyboard-shortcut-row-' + row.id"
      )
        template(#trailing)
          StandardSelect(
            select-test-id="keyboard-shortcut-send-select"
            :model-value="sendShortcut"
            :options="sendShortcutOptions"
            :aria-label="t(row.action)"
            compact
            @change="setSendShortcut"
          )
      DsRow(
        v-else
        :title="t(row.action)"
        :subtitle="getRowHint(row) ? t(getRowHint(row)) : ''"
        :test-id="'keyboard-shortcut-row-' + row.id"
      )
        template(#trailing)
          span.shortcut-keys.shortcut-keys-wrap(v-if="getRowCombos(row).length")
            template(v-for="(combo, comboIndex) in getRowCombos(row)" :key="comboIndex")
              span.shortcut-or(v-if="comboIndex > 0") /
              span.shortcut-keys
                template(v-for="(key, keyIndex) in combo" :key="keyIndex")
                  span.shortcut-plus(v-if="keyIndex > 0") +
                  span.shortcut-kbd {{ formatShortcutCombo([key], IS_APPLE) }}
          span.shortcut-or(v-else) —
</template>

<style scoped>
.shortcut-keys {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  flex-wrap: nowrap;
  flex-shrink: 0;
  white-space: nowrap;
}

.shortcut-keys-wrap {
  flex-wrap: wrap;
  justify-content: flex-end;
}

.shortcut-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--ds-space-6);
  height: var(--ds-space-6);
  padding: 0 var(--ds-space-1-5);
  border-radius: var(--ds-radius-sm);
  background: var(--light-secondary-text-color);
  color: var(--secondary-text-color);
  font-family: var(--font-monospace);
  font-size: var(--ds-text-base);
  font-weight: var(--font-weight-bold);
  line-height: var(--ds-leading-none);
}

.shortcut-plus {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xs);
  opacity: var(--ds-opacity-medium);
}

.shortcut-or {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-base);
  margin: 0 var(--ds-space-0-5);
  opacity: var(--ds-opacity-soft);
}
</style>
