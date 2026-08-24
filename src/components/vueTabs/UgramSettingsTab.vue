<script setup lang="ts">
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import type {
  UgramForwardMode,
  UgramSettings,
  UgramShadowHideRule,
  UgramTranslationProvider,
  UgramUXDensity,
  UgramUXMotion,
  UgramUXPresetId
} from '@config/state';
import type {LangPackKey} from '@lib/langPack';
import {toastNew} from '@components/toast';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';
import {createShadowHideRule, exportShadowHideRules, importShadowHideRules} from '@/ugram/features/shadowHide';

type RadioOption<Value extends string> = {
  value: Value,
  langKey: LangPackKey,
  testId: string
};

type ShadowHideRuleView = Readonly<UgramShadowHideRule>;

const UX_PRESET_OPTIONS: RadioOption<UgramUXPresetId>[] = [
  {value: 'swift', langKey: 'Ugram.UX.Preset.Swift', testId: 'ugram-ux-preset-swift'},
  {value: 'tdesktop', langKey: 'Ugram.UX.Preset.TDesktop', testId: 'ugram-ux-preset-tdesktop'},
  {value: 'compact', langKey: 'Ugram.UX.Preset.Compact', testId: 'ugram-ux-preset-compact'},
  {value: 'touch', langKey: 'Ugram.UX.Preset.Touch', testId: 'ugram-ux-preset-touch'},
  {value: 'webk', langKey: 'Ugram.UX.Preset.WebK', testId: 'ugram-ux-preset-webk'}
];

const UX_DENSITY_OPTIONS: RadioOption<UgramUXDensity>[] = [
  {value: 'balanced', langKey: 'Ugram.UX.Density.Balanced', testId: 'ugram-ux-density-balanced'},
  {value: 'compact', langKey: 'Ugram.UX.Density.Compact', testId: 'ugram-ux-density-compact'},
  {value: 'comfortable', langKey: 'Ugram.UX.Density.Comfortable', testId: 'ugram-ux-density-comfortable'}
];

const UX_MOTION_OPTIONS: RadioOption<UgramUXMotion>[] = [
  {value: 'expressive', langKey: 'Ugram.UX.Motion.Expressive', testId: 'ugram-ux-motion-expressive'},
  {value: 'balanced', langKey: 'Ugram.UX.Motion.Balanced', testId: 'ugram-ux-motion-balanced'},
  {value: 'reduced', langKey: 'Ugram.UX.Motion.Reduced', testId: 'ugram-ux-motion-reduced'}
];

const FORWARD_OPTIONS: RadioOption<UgramForwardMode>[] = [
  {value: 'default', langKey: 'Ugram.MessageTools.Forward.Default', testId: 'ugram-forward-default'},
  {value: 'hideSender', langKey: 'Ugram.MessageTools.Forward.HideSender', testId: 'ugram-forward-hide-sender'},
  {value: 'dropCaptions', langKey: 'Ugram.MessageTools.Forward.DropCaptions', testId: 'ugram-forward-drop-captions'}
];

const TRANSLATION_OPTIONS: RadioOption<UgramTranslationProvider>[] = [
  {value: 'telegram', langKey: 'Ugram.MessageTools.Translation.Telegram', testId: 'ugram-translation-telegram'},
  {value: 'local', langKey: 'Ugram.MessageTools.Translation.Local', testId: 'ugram-translation-local'}
];

const RETENTION_OPTIONS: Array<{value: 7 | 30 | 90, langKey: LangPackKey, testId: string}> = [
  {value: 7, langKey: 'Ugram.History.Retention.7', testId: 'ugram-history-retention-7'},
  {value: 30, langKey: 'Ugram.History.Retention.30', testId: 'ugram-history-retention-30'},
  {value: 90, langKey: 'Ugram.History.Retention.90', testId: 'ugram-history-retention-90'}
];

const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const draftRule = ref('');
const languageVersion = ref(0);

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

onBeforeUnmount(() => lifecycle.dispose());

const ugram = computed(() => settings.value.ugram);
const languageCode = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().languageCode;
});
const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

const setAppSetting = settingsAdapter.set as unknown as (...args: unknown[]) => Promise<void>;

function t(key: LangPackKey) {
  return i18nAdapter.t(key);
}

function setUgramSetting(path: string[], value: unknown) {
  void setAppSetting('ugram', ...path, value);
  settings.value = settingsAdapter.getSnapshot();
}

function setGhostMode(key: keyof UgramSettings['ghostMode'], value: boolean) {
  setUgramSetting(['ghostMode', key], value);
}

function setHistory(key: keyof UgramSettings['history'], value: boolean | number) {
  setUgramSetting(['history', key], value);
}

function setFiltersEnabled(value: boolean) {
  setUgramSetting(['filters', 'enabled'], value);
}

function setFilterRules(rules: ReadonlyArray<ShadowHideRuleView>) {
  setUgramSetting(['filters', 'rules'], rules.map((rule) => ({...rule})));
}

function setAppearance(key: keyof UgramSettings['appearance'], value: boolean) {
  setUgramSetting(['appearance', key], value);
}

function setMessageTool(key: keyof UgramSettings['messageTools'], value: UgramForwardMode | UgramTranslationProvider) {
  setUgramSetting(['messageTools', key], value);
}

function setUx(key: keyof UgramSettings['ux'], value: UgramUXPresetId | UgramUXDensity | UgramUXMotion) {
  setUgramSetting(['ux', key], value);
}

function getChecked(event: Event) {
  return (event.currentTarget as HTMLInputElement).checked;
}

function addShadowHideRule() {
  const rule = createShadowHideRule(draftRule.value.trim());
  if(!rule) {
    toastNew({langPackKey: 'Ugram.Filters.InvalidRule'});
    return;
  }

  setFilterRules([...ugram.value.filters.rules, rule]);
  draftRule.value = '';
}

function setRuleEnabled(rule: ShadowHideRuleView, enabled: boolean) {
  setFilterRules(ugram.value.filters.rules.map((item) => item.id === rule.id ? {...item, enabled} : item));
}

function clearHistory() {
  void managerAccess.get('appUgramManager').clearRecords().then(() => {
    toastNew({langPackKey: 'Ugram.History.Cleared'});
  });
}

function exportRules() {
  const rules = ugram.value.filters.rules.map((rule) => ({...rule}));
  const blob = new Blob([exportShadowHideRules(rules)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'ugram-shadow-hide.json';
  anchor.click();
  URL.revokeObjectURL(url);
}

function importRules() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = async() => {
    const text = await input.files?.[0]?.text();
    if(!text) {
      return;
    }

    setFilterRules(importShadowHideRules(text));
  };
  input.click();
}
</script>

<template lang="pug">
div.ugram-settings(data-testid="ugram-settings" :data-language="languageCode" :dir="isRTL ? 'rtl' : 'ltr'")
  .sidebar-left-section-container(data-testid="ugram-settings-intro")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.Settings.Caption') }}
    .sidebar-left-section-caption {{ t('Ugram.Settings.Caption') }}

  .sidebar-left-section-container(data-testid="ugram-settings-ghost")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.Ghost.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideReadReceipts') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-ghost-hide-read-receipts" :checked="ugram.ghostMode.hideReadReceipts" :aria-label="t('Ugram.Ghost.HideReadReceipts')" @change="setGhostMode('hideReadReceipts', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideTyping') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-ghost-hide-typing" :checked="ugram.ghostMode.hideTyping" :aria-label="t('Ugram.Ghost.HideTyping')" @change="setGhostMode('hideTyping', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title
                | {{ t('Ugram.Ghost.HideOnline') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-ghost-hide-online" :checked="ugram.ghostMode.hideOnline" :aria-label="t('Ugram.Ghost.HideOnline')" @change="setGhostMode('hideOnline', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Ghost.HideStories') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-ghost-hide-stories" :checked="ugram.ghostMode.hideStories" :aria-label="t('Ugram.Ghost.HideStories')" @change="setGhostMode('hideStories', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="ugram-settings-history")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.History.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.KeepDeleted') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-history-keep-deleted" :checked="ugram.history.keepDeletedMessages" :aria-label="t('Ugram.History.KeepDeleted')" @change="setHistory('keepDeletedMessages', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.KeepEdits') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-history-keep-edits" :checked="ugram.history.keepEditHistory" :aria-label="t('Ugram.History.KeepEdits')" @change="setHistory('keepEditHistory', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.Retention') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in RETENTION_OPTIONS" :key="option.value" :data-testid="option.testId" @click="setHistory('retentionDays', option.value)")
              label.radio-field
                input(type="radio" name="ugram-retention" :value="option.value" :checked="ugram.history.retentionDays === option.value" :aria-label="t(option.langKey)" @change="setHistory('retentionDays', option.value)")
                .radio-field-main {{ t(option.langKey) }}
          .row.no-subtitle.row-clickable.hover-effect(data-testid="ugram-history-clear" role="button" tabindex="0" @click="clearHistory" @keydown.enter.prevent="clearHistory" @keydown.space.prevent="clearHistory")
            .row-title-row.row-row
              .row-title {{ t('Ugram.History.Clear') }}

  .sidebar-left-section-container(data-testid="ugram-settings-filters")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.Filters.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.Enabled') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-filters-enabled" :checked="ugram.filters.enabled" :aria-label="t('Ugram.Filters.Enabled')" @change="setFiltersEnabled(getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.ShadowHide') }}
          .row.no-subtitle
            input.input-field-input(data-testid="ugram-filter-rule-input" v-model="draftRule" :placeholder="t('Ugram.Filters.RulePlaceholder')" type="text")
          .row.no-subtitle.row-clickable.hover-effect(data-testid="ugram-filter-add" role="button" tabindex="0" @click="addShadowHideRule" @keydown.enter.prevent="addShadowHideRule" @keydown.space.prevent="addShadowHideRule")
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.AddRule') }}
          label.row.no-subtitle.row-clickable.hover-effect(v-for="rule in ugram.filters.rules" :key="rule.id" :data-testid="'ugram-filter-rule-' + rule.id")
            .row-title-row.row-row
              .row-title {{ rule.pattern }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(:data-testid="'ugram-filter-rule-toggle-' + rule.id" :checked="rule.enabled" :aria-label="rule.pattern" @change="setRuleEnabled(rule, getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          .row.no-subtitle.row-clickable.hover-effect(data-testid="ugram-filter-export" role="button" tabindex="0" @click="exportRules" @keydown.enter.prevent="exportRules" @keydown.space.prevent="exportRules")
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.Export') }}
          .row.no-subtitle.row-clickable.hover-effect(data-testid="ugram-filter-import" role="button" tabindex="0" @click="importRules" @keydown.enter.prevent="importRules" @keydown.space.prevent="importRules")
            .row-title-row.row-row
              .row-title {{ t('Ugram.Filters.Import') }}

  .sidebar-left-section-container(data-testid="ugram-settings-message-tools")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.MessageTools.Section') }}
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.MessageTools.Forward') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in FORWARD_OPTIONS" :key="option.value" :data-testid="option.testId")
              label.radio-field
                input(type="radio" name="ugram-forward-mode" :value="option.value" :checked="ugram.messageTools.forwardMode === option.value" :aria-label="t(option.langKey)" @change="setMessageTool('forwardMode', option.value)")
                .radio-field-main {{ t(option.langKey) }}
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.MessageTools.Translation') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in TRANSLATION_OPTIONS" :key="option.value" :data-testid="option.testId")
              label.radio-field
                input(type="radio" name="ugram-translation" :value="option.value" :checked="ugram.messageTools.translationProvider === option.value" :aria-label="t(option.langKey)" @change="setMessageTool('translationProvider', option.value)")
                .radio-field-main {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="ugram-settings-appearance")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.Appearance.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.StreamerMode.Enabled') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-appearance-streamer-mode" :checked="ugram.appearance.streamerMode" :aria-label="t('Ugram.StreamerMode.Enabled')" @change="setAppearance('streamerMode', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Appearance.EnhancedVisuals') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="ugram-appearance-local-extras" :checked="ugram.appearance.localVisualExtras" :aria-label="t('Ugram.Appearance.EnhancedVisuals')" @change="setAppearance('localVisualExtras', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="ugram-settings-ux-preset")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.UX.Section') }}
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.UX.Preset') }}
              .row-subtitle-row.row-row
                .row-subtitle {{ t('Ugram.UX.Preset.Description') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in UX_PRESET_OPTIONS" :key="option.value" :data-testid="option.testId")
              label.radio-field
                input(type="radio" name="ugram-ux-preset" :value="option.value" :checked="ugram.ux.preset === option.value" :aria-label="t(option.langKey)" @change="setUx('preset', option.value)")
                .radio-field-main {{ t(option.langKey) }}
      .sidebar-left-section-caption {{ t('Ugram.UX.Caption') }}

  .sidebar-left-section-container(data-testid="ugram-settings-ux-density")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.UX.Density') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in UX_DENSITY_OPTIONS" :key="option.value" :data-testid="option.testId")
              label.radio-field
                input(type="radio" name="ugram-ux-density" :value="option.value" :checked="ugram.ux.density === option.value" :aria-label="t(option.langKey)" @change="setUx('density', option.value)")
                .radio-field-main {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="ugram-settings-ux-motion")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.UX.Motion') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in UX_MOTION_OPTIONS" :key="option.value" :data-testid="option.testId")
              label.radio-field
                input(type="radio" name="ugram-ux-motion" :value="option.value" :checked="ugram.ux.motion === option.value" :aria-label="t(option.langKey)" @change="setUx('motion', option.value)")
                .radio-field-main {{ t(option.langKey) }}
</template>
