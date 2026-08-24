<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import {IS_APPLE} from '@environment/userAgent';
import styles from '@components/sidebarLeft/tabs/keyboardShortcuts.module.scss';
import {
  formatShortcutCombo,
  getNewLineKeys,
  getPasscodeLockKeys,
  KEYBOARD_SHORTCUT_SECTIONS,
  type KeyboardShortcutCombo,
  type KeyboardShortcutRow
} from '@components/vueTabs/keyboardShortcutsModel';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';

const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const appStateManager = createManagerAccess().get('appStateManager');
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const passcodeKeys = ref<KeyboardShortcutCombo>();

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

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function getRowCombos(row: KeyboardShortcutRow): readonly KeyboardShortcutCombo[] {
  if(row.kind === 'newLine') return [getNewLineKeys(sendShortcut.value)];
  if(row.kind === 'passcode') return passcodeKeys.value ? [passcodeKeys.value] : [];
  return row.combos || [];
}

function getRowHint(row: KeyboardShortcutRow) {
  return row.kind === 'passcode' && passcodeKeys.value ? undefined : row.hint;
}

function setSendShortcut(event: Event) {
  const value = (event.currentTarget as HTMLSelectElement).value as typeof sendShortcut.value;
  void settingsAdapter.setPath(['sendShortcut'], value);
  settings.value = settingsAdapter.getSnapshot();
}

onMounted(() => {
  void appStateManager.getState().then((state) => {
    if(lifecycle.disposed) return;
    passcodeKeys.value = getPasscodeLockKeys(state?.settings?.passcode);
  });
});

const SEND_SHORTCUT_OPTIONS = [
  {value: 'enter', combo: ['enter']},
  {value: 'ctrlEnter', combo: ['ctrl', 'enter']}
] as const;
</script>

<template lang="pug">
div.keyboard-shortcuts(data-testid="keyboard-shortcuts" :dir="isRTL ? 'rtl' : 'ltr'")
  template(v-for="section in KEYBOARD_SHORTCUT_SECTIONS" :key="section.id")
    .sidebar-left-section-container(:data-testid="'keyboard-shortcuts-section-' + section.id")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t(section.name) }}
            template(v-for="row in section.rows" :key="row.id")
              .row.no-subtitle.row-clickable.hover-effect(
                v-if="row.kind === 'send'"
                :data-testid="'keyboard-shortcut-row-' + row.id"
              )
                .row-title-row.row-row
                  .row-title {{ t(row.action) }}
                  .row-right
                    select.keyboard-shortcuts-select(
                      :value="sendShortcut"
                      :aria-label="t(row.action)"
                      data-testid="keyboard-shortcut-send-select"
                      @change="setSendShortcut"
                    )
                      option(v-for="option in SEND_SHORTCUT_OPTIONS" :key="option.value" :value="option.value") {{ formatShortcutCombo(option.combo, IS_APPLE) }}
              .row(v-else :class="{'no-subtitle': !getRowHint(row)}" :data-testid="'keyboard-shortcut-row-' + row.id")
                .row-title-row.row-row
                  .row-title {{ t(row.action) }}
                  .row-title.row-title-right.row-title-right-secondary
                    span(:class="styles.keys" v-if="getRowCombos(row).length")
                      template(v-for="(combo, comboIndex) in getRowCombos(row)" :key="comboIndex")
                        span(:class="styles.or" v-if="comboIndex > 0") /
                        span(:class="styles.keys")
                          template(v-for="(key, keyIndex) in combo" :key="keyIndex")
                            span(:class="styles.plus" v-if="keyIndex > 0") +
                            span(:class="styles.kbd") {{ formatShortcutCombo([key], IS_APPLE) }}
                    span(:class="styles.or" v-else) —
                .row-subtitle-row.row-row(v-if="getRowHint(row)")
                  .row-subtitle {{ t(getRowHint(row)!) }}
      .sidebar-left-section-caption.sidebar-left-section-content(v-if="section.caption") {{ t(section.caption) }}
</template>
