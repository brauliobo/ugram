<script setup vapor>import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import {IS_APPLE} from '@environment/userAgent';
import styles from '@components/sidebarLeft/tabs/keyboardShortcuts.module.scss';
import {formatShortcutCombo, getNewLineKeys, getPasscodeLockKeys, KEYBOARD_SHORTCUT_SECTIONS} from '@components/vueTabs/keyboardShortcutsModel';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter} from '@/vue/adapters';
import useAppState from '@/vue/composables/useAppState';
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
    if(row.kind === 'newLine')
        return [getNewLineKeys(sendShortcut.value)];
    if(row.kind === 'passcode')
        return passcodeKeys.value ? [passcodeKeys.value] : [];
    return row.combos || [];
}
function getRowHint(row) {
    return row.kind === 'passcode' && passcodeKeys.value ? undefined : row.hint;
}
function setSendShortcut(event) {
    const value = event.currentTarget.value;
    void settingsAdapter.setPath(['sendShortcut'], value);
    settings.value = settingsAdapter.getSnapshot();
}
const SEND_SHORTCUT_OPTIONS = [
    {value: 'enter', combo: ['enter']},
    {value: 'ctrlEnter', combo: ['ctrl', 'enter']}
];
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
                    span(:class="styles.keys" style="flex-wrap: wrap; justify-content: flex-end;" v-if="getRowCombos(row).length")
                      template(v-for="(combo, comboIndex) in getRowCombos(row)" :key="comboIndex")
                        span(:class="styles.or" v-if="comboIndex > 0") /
                        span(:class="styles.keys")
                          template(v-for="(key, keyIndex) in combo" :key="keyIndex")
                            span(:class="styles.plus" v-if="keyIndex > 0") +
                            span(:class="styles.kbd") {{ formatShortcutCombo([key], IS_APPLE) }}
                    span(:class="styles.or" v-else) —
                .row-subtitle-row.row-row(v-if="getRowHint(row)")
                  .row-subtitle {{ t(getRowHint(row)) }}
      .sidebar-left-section-caption.sidebar-left-section-content(v-if="section.caption") {{ t(section.caption) }}
</template>
