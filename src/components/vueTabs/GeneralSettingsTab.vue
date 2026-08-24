<script setup lang="ts">
import {createSignal} from 'solid-js';
import {render} from 'solid-js/web';
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import type {AppTheme, StateSettings} from '@config/state';
import type {BaseTheme} from '@layer';
import ChatThemesPicker from '@components/chatThemesPicker';
import type {AccentPreset} from '@config/themePresets';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import appDownloadManager from '@lib/appDownloadManager';
import eachMinute from '@helpers/eachMinute';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import themeController from '@helpers/themeController';
import IS_GEOLOCATION_SUPPORTED from '@environment/geolocationSupport';
import {getIconContent} from '@components/icon';
import rootScope from '@lib/rootScope';
import type {LangPackKey} from '@lib/langPack';
import {
  createAdapterLifecycle,
  createAppSettingsAdapter,
  createI18nAdapter,
  subscribeToRootScopeEvent
} from '@/vue/adapters';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {
  GENERAL_DISTANCE_UNITS,
  GENERAL_TEXT_SIZE_MAX,
  GENERAL_TEXT_SIZE_MIN,
  GENERAL_THEME_VARIANTS,
  GENERAL_TIME_FORMATS,
  formatTimePreview,
  getAccentCircleStyle,
  getAccentPickerState,
  getLiteModeStatusKey,
  getTextSizeProgress,
  type GeneralThemeVariant,
  type GeneralTimeFormat
} from '@components/vueTabs/generalSettingsModel';

type ThemeViewState = {
  id: string,
  name: AppTheme['name'],
  baseTheme: BaseTheme['_']
};

const props = defineProps<{
  tab: VueTabBridge,
  openChatBackground: () => void,
  openPowerSaving: () => void
}>();

const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const themeVersion = ref(0);
const now = ref(new Date());
const themePickerHost = ref<HTMLDivElement>();
const accentPickerHost = ref<HTMLDivElement>();
let cancelTimeUpdates: (() => void) | undefined;
let themePickerDispose: (() => void) | undefined;
let setSolidThemeState: ((state: ThemeViewState) => void) | undefined;

function readThemeState(): ThemeViewState {
  const theme = themeController.getTheme();
  return {
    id: String(theme.id ?? ''),
    name: theme.name,
    baseTheme: themeController.getBaseThemeForName(theme.name)
  };
}

const initialThemeState = readThemeState();

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

subscribeToRootScopeEvent('theme_changed', () => {
  const nextState = readThemeState();
  themeVersion.value += 1;
  setSolidThemeState?.(nextState);
  queueMicrotask(centerAccentSelection);
}, lifecycle);

onBeforeUnmount(() => {
  lifecycle.dispose();
  cancelTimeUpdates?.();
  themePickerDispose?.();
});

const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

const currentThemeState = computed(() => {
  themeVersion.value;
  return readThemeState();
});

const accentState = computed(() => getAccentPickerState(
  {id: currentThemeState.value.id},
  currentThemeState.value.baseTheme
));

const isTinted = computed(() => {
  themeVersion.value;
  return themeController.getResolvedThemeName() === 'tinted';
});

const textSizeProgress = computed(() => getTextSizeProgress(settings.value.messagesTextSize));
const liteModeStatus = computed(() => {
  languageVersion.value;
  return i18nAdapter.t(getLiteModeStatusKey(!!settings.value.liteMode.all));
});

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function setSetting(path: readonly string[], value: unknown) {
  void settingsAdapter.setPath(path, value);
  settings.value = settingsAdapter.getSnapshot();
}

function setTextSizeFromEvent(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  setSetting(['messagesTextSize'], input.valueAsNumber);
}

async function setThemeVariant(value: GeneralThemeVariant) {
  const persistence = settingsAdapter.setPath(['theme'], value);
  settings.value = settingsAdapter.getSnapshot();
  await persistence;
  rootScope.dispatchEvent('theme_change');
}

function timePreview(format: GeneralTimeFormat) {
  return formatTimePreview(now.value, format);
}

function openChatBackground() {
  props.openChatBackground();
}

function openPowerSaving() {
  props.openPowerSaving();
}

function applyAccentPreset(preset: AccentPreset) {
  void themeController.applyAccentPreset(preset);
}

function resetAccentPreset() {
  void themeController.resetActiveTheme();
}

function centerAccentSelection() {
  const container = accentPickerHost.value;
  const active = container?.querySelector<HTMLElement>('.accent-circle--active');
  if(!container || !active) {
    return;
  }

  fastSmoothScroll({
    element: active,
    container,
    axis: 'x',
    position: 'center'
  });
}

onMounted(() => {
  cancelTimeUpdates = eachMinute(() => {
    now.value = new Date();
  });

  void ChatBackgroundStore.preloadWallPapers(rootScope.managers, appDownloadManager);

  const host = themePickerHost.value;
  if(!host) {
    return;
  }

  themePickerDispose = render(() => {
    const [selectedId, setSelectedId] = createSignal(initialThemeState.id);
    const [baseTheme, setBaseTheme] = createSignal(initialThemeState.baseTheme);
    setSolidThemeState = (state) => {
      setSelectedId(state.id);
      setBaseTheme(state.baseTheme);
    };

    return ChatThemesPicker({
      selectedId,
      baseTheme,
      onSelect: (theme) => void themeController.applyNewTheme(theme),
      recenterOnBaseChange: true
    });
  }, host);
});
</script>

<template lang="pug">
div.general-settings(data-testid="general-settings" :dir="isRTL ? 'rtl' : 'ltr'")
  .sidebar-left-section-container(data-testid="general-settings-display")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Settings') }}
          .range-setting-selector(data-testid="general-text-size")
            .range-setting-selector-details
              .range-setting-selector-name {{ t('TextSize') }}
              .range-setting-selector-value {{ settings.messagesTextSize }}
            .progress-line
              .progress-line__filled(:style="{width: textSizeProgress + '%'}")
              input.progress-line__seek(type="range" :min="GENERAL_TEXT_SIZE_MIN" :max="GENERAL_TEXT_SIZE_MAX" step="1" :value="settings.messagesTextSize" data-testid="general-text-size-input" :aria-label="t('TextSize')" @input="setTextSizeFromEvent")
          button.btn-primary.btn-transparent(type="button" data-testid="general-chat-background" @click="openChatBackground")
            span.tgico.button-icon.image {{ getIconContent('image') }}
            | {{ t('ChatBackground') }}
          .row.no-subtitle.row-clickable.hover-effect(data-testid="general-power-saving" @click="openPowerSaving")
            .row-title-row.row-row
              .row-title {{ t('LiteMode.EnableText') }}
              .row-title.row-title-right.row-title-right-secondary {{ liteModeStatus }}
            span.row-icon.tgico.animations {{ getIconContent('animations') }}

  .sidebar-left-section-container(data-testid="general-settings-theme")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ColorTheme') }}
          div(data-testid="general-theme-picker" ref="themePickerHost")
          form.general-theme-variants(style="margin-top: .5rem")
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_THEME_VARIANTS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  label.radio-field
                    input(type="radio" name="general-theme" :value="option.value" :checked="settings.theme === option.value" :aria-label="t(option.langKey)" @change="setThemeVariant(option.value)")
                    .radio-field-main {{ t(option.langKey) }}
          .accent-picker-frame(v-if="isTinted")
            .scrollable.scrollable-x.accent-picker(data-testid="general-accent-picker" ref="accentPickerHost")
              div.accent-circle.accent-circle--default(v-if="accentState.showDefault" :class="{'accent-circle--active': accentState.activeId === ''}" role="button" tabindex="0" data-testid="general-accent-default" :aria-label="t('Ugram.MessageTools.Forward.Default')" @click="resetAccentPreset" @keydown.enter.prevent="resetAccentPreset" @keydown.space.prevent="resetAccentPreset")
                .accent-circle__inner
              div.accent-circle(v-for="preset in accentState.presets" :key="preset.id" :class="{'accent-circle--active': accentState.activeId === 'preset:' + preset.id}" :style="getAccentCircleStyle(preset)" role="button" tabindex="0" :data-testid="'general-accent-' + preset.id" :aria-label="'Accent ' + preset.id" @click="applyAccentPreset(preset)" @keydown.enter.prevent="applyAccentPreset(preset)" @keydown.space.prevent="applyAccentPreset(preset)")
                .accent-circle__inner

  .sidebar-left-section-container(v-if="IS_GEOLOCATION_SUPPORTED" data-testid="general-settings-distance")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('DistanceUnitsTitle') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_DISTANCE_UNITS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  label.radio-field
                    input(type="radio" name="general-distance-unit" :value="option.value" :checked="settings.distanceUnit === option.value" :aria-label="t(option.langKey)" @change="setSetting(['distanceUnit'], option.value)")
                    .radio-field-main {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="general-settings-time")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('General.TimeFormat') }}
          form
            label.row.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_TIME_FORMATS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  label.radio-field
                    input(type="radio" name="general-time-format" :value="option.value" :checked="settings.timeFormat === option.value" :aria-label="t(option.langKey)" @change="setSetting(['timeFormat'], option.value)")
                    .radio-field-main {{ t(option.langKey) }}
                .row-subtitle-row.row-row
                  .row-subtitle {{ timePreview(option.value) }}
</template>
