<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import ChatThemesPicker from '@components/vueTabs/ChatThemesPicker.vue';
import InterfaceScaleControl from '@components/vueTabs/InterfaceScaleControl.vue';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import appDownloadManager from '@lib/appDownloadManager';
import eachMinute from '@helpers/eachMinute';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import themeController from '@helpers/themeController';
import IS_GEOLOCATION_SUPPORTED from '@environment/geolocationSupport';
import {getIconContent} from '@components/icon';
import {SETTINGS_INIT} from '@config/state';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import {
  GENERAL_AUTO_NIGHT_OPTIONS,
  GENERAL_DISTANCE_UNITS,
  GENERAL_FONT_FAMILIES,
  GENERAL_FORWARD_OPTIONS,
  GENERAL_TEXT_SIZE_MAX,
  GENERAL_TEXT_SIZE_MIN,
  GENERAL_THEME_CARDS,
  GENERAL_TIME_FORMATS,
  GENERAL_TRANSLATION_OPTIONS,
  GENERAL_UX_DENSITY_OPTIONS,
  GENERAL_UX_MOTION_OPTIONS,
  GENERAL_UX_PRESET_OPTIONS,
  formatTimePreview,
  getAccentCircleStyle,
  getAccentPickerState,
  getAutoNightMode,
  getLiteModeStatusKey,
  getTextSizeProgress,
  resolveThemeForAutoNightMode
} from '@components/vueTabs/generalSettingsModel';

const props = defineProps({
  tab: {type: Object, required: true},
  openChatBackground: {type: Function, required: true},
  openPowerSaving: {type: Function, required: true},
  settingsAdapter: {type: Object, default: undefined},
  i18nAdapter: {type: Object, default: undefined}
});

const settingsAdapter = props.settingsAdapter || createAppSettingsAdapter();
const i18nAdapter = props.i18nAdapter || createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const themeVersion = ref(0);
const now = ref(new Date());
const accentPickerHost = ref();
const nameColorExpanded = ref(false);
const autoNightExpanded = ref(false);
const fontFamilyExpanded = ref(false);
const PEER_NAME_COLOR_IDS = [0, 1, 2, 3, 4, 5, 6];
let cancelTimeUpdates;

function readSelfProfile() {
  const peer = rootScope.myId ? apiManagerProxy.getUser?.(rootScope.myId) : null;
  const name = [peer?.first_name, peer?.last_name].filter(Boolean).join(' ') || peer?.username || 'You';
  const colorId = peer?.color?.color ?? (rootScope.myId ? Math.abs(Number(rootScope.myId)) % 7 : 0);
  return {name, colorId};
}

const selfProfile = shallowRef(readSelfProfile());
const selectedNameColorId = ref(selfProfile.value.colorId);

function peerColorClass(colorId) {
  return `peer-color-${((Number(colorId) % 7) + 7) % 7}`;
}

const currentAutoNightLabel = computed(() => {
  const opt = GENERAL_AUTO_NIGHT_OPTIONS.find((item) => item.value === autoNightMode.value);
  return opt ? t(opt.langKey) : '';
});

const currentFontFamilyLabel = computed(() => {
  const opt = GENERAL_FONT_FAMILIES.find((item) => item.value === currentFontFamily.value);
  return opt ? t(opt.langKey) : '';
});

async function selectNameColor(colorId) {
  selectedNameColorId.value = colorId;
  try {
    await rootScope.managers?.appAccountManager?.updateColor?.({forProfile: false, color: colorId});
  } catch(_error) {
    // Non-premium accounts may reject account.updateColor; keep UI responsive without throwing
  }
}

function readThemeState() {
  const theme = themeController.getTheme();
  return {
    id: String(theme.id ?? ''),
    name: theme.name,
    baseTheme: themeController.getBaseThemeForName(theme.name)
  };
}

settingsAdapter.subscribe(({settings: nextSettings}) => {
  settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);
subscribeToRootScopeEvent('theme_changed', () => {
  themeVersion.value += 1;
  queueMicrotask(centerAccentSelection);
}, lifecycle);

onBeforeUnmount(() => {
  lifecycle.dispose();
  cancelTimeUpdates?.();
});

const isRTL = computed(() => {
  languageVersion.value;
  return i18nAdapter.getSnapshot().isRTL;
});

const currentThemeState = computed(() => {
  themeVersion.value;
  return readThemeState();
});

const resolvedThemeName = computed(() => {
  themeVersion.value;
  return themeController.getResolvedThemeName();
});

const accentState = computed(() => getAccentPickerState({id: currentThemeState.value.id}, currentThemeState.value.baseTheme));
const autoNightMode = computed(() => getAutoNightMode(settings.value?.theme));
const currentFontFamily = computed(() => settings.value?.fontFamily || 'default');
const textSizeProgress = computed(() => getTextSizeProgress(settings.value.messagesTextSize));
const liteModeStatus = computed(() => {
  languageVersion.value;
  return i18nAdapter.t(getLiteModeStatusKey(!!settings.value.liteMode.all));
});
const ugram = computed(() => settings.value?.ugram || SETTINGS_INIT.ugram);

function setUgramSetting(path, value) {
  setSetting(['ugram', ...path], value);
}

function setAppearance(key, value) {
  setUgramSetting(['appearance', key], value);
}

function setMessageTool(key, value) {
  setUgramSetting(['messageTools', key], value);
}

function setUx(key, value) {
  setUgramSetting(['ux', key], value);
}

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

function setSetting(path, value) {
  void settingsAdapter.setPath(path, value);
  settings.value = settingsAdapter.getSnapshot();
}

function setTextSizeFromEvent(event) {
  const input = event.currentTarget;
  setSetting(['messagesTextSize'], input.valueAsNumber);
}

async function setThemeVariant(value) {
  const persistence = settingsAdapter.setPath(['theme'], value);
  settings.value = settingsAdapter.getSnapshot();
  await persistence;
  rootScope.dispatchEvent('theme_change');
}

function setAutoNightMode(mode) {
  const nextTheme = resolveThemeForAutoNightMode(mode, settings.value?.lastThemeNames);
  void setThemeVariant(nextTheme);
}

function isThemeCardSelected(cardValue) {
  if(settings.value?.theme === 'system') {
    return resolvedThemeName.value === cardValue;
  }
  return settings.value?.theme === cardValue;
}

function onFontFamilyChange(event) {
  setSetting(['fontFamily'], event.currentTarget.value);
}

function timePreview(format) {
  return formatTimePreview(now.value, format);
}

function openChatBackground() {
  props.openChatBackground();
}

function openPowerSaving() {
  props.openPowerSaving();
}

function applyAccentPreset(preset) {
  void themeController.applyAccentPreset(preset);
}

function resetAccentPreset() {
  void themeController.resetActiveTheme();
}

function applyTheme(theme) {
  void themeController.applyNewTheme(theme);
}

function centerAccentSelection() {
  const container = accentPickerHost.value;
  const active = container?.querySelector('.accent-circle--active');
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
});
</script>

<template lang="pug">
div.general-settings(data-testid="general-settings" :dir="isRTL ? 'rtl' : 'ltr'")
  .sidebar-left-section-container(data-testid="general-settings-theme")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Settings.Themes') }}
          form.general-theme-cards(role="radiogroup" :aria-label="t('Settings.Themes')")
            label.theme-card(
              v-for="card in GENERAL_THEME_CARDS"
              :key="card.value"
              :class="[card.previewClass, {'theme-card--selected': isThemeCardSelected(card.value)}]"
              :data-testid="card.testId"
            )
              input.theme-card__input(
                type="radio"
                name="general-theme"
                :value="card.value"
                :checked="isThemeCardSelected(card.value)"
                :aria-label="t(card.langKey)"
                @change="setThemeVariant(card.value)"
              )
              .theme-card__preview
                .theme-card__bubble.theme-card__bubble--in
                .theme-card__bubble.theme-card__bubble--out
                .theme-card__radio
                  .theme-card__radio-dot
              .theme-card__label {{ t(card.langKey) }}

          .accent-picker-frame(v-if="accentState.presets.length")
            .scrollable.scrollable-x.accent-picker(data-testid="general-accent-picker" ref="accentPickerHost")
              div.accent-circle.accent-circle--default(
                v-if="accentState.showDefault"
                :class="{'accent-circle--active': accentState.activeId === ''}"
                role="button"
                tabindex="0"
                data-testid="general-accent-default"
                :aria-label="t('Ugram.MessageTools.Forward.Default')"
                @click="resetAccentPreset"
                @keydown.enter.prevent="resetAccentPreset"
                @keydown.space.prevent="resetAccentPreset"
              )
                .accent-circle__inner
              div.accent-circle(
                v-for="preset in accentState.presets"
                :key="preset.id"
                :class="{'accent-circle--active': accentState.activeId === 'preset:' + preset.id}"
                :style="getAccentCircleStyle(preset)"
                role="button"
                tabindex="0"
                :data-testid="'general-accent-' + preset.id"
                :aria-label="'Accent ' + preset.id"
                @click="applyAccentPreset(preset)"
                @keydown.enter.prevent="applyAccentPreset(preset)"
                @keydown.space.prevent="applyAccentPreset(preset)"
              )
                .accent-circle__inner

          label.row.row-with-padding.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title
                .checkbox-field
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="general-system-accent-color"
                    :checked="!!settings?.systemAccentColor"
                    :aria-label="t('Settings.SystemAccentColor')"
                    @change="setSetting(['systemAccentColor'], $event.currentTarget.checked)"
                  )
                  .checkbox-box
                    .checkbox-box-background
                    .checkbox-box-border
                    .checkbox-box-check
                      svg.checkbox-box-check-svg(viewBox="0 0 24 24")
                        use(href="#check")
                  span.checkbox-caption {{ t('Settings.SystemAccentColor') }}

  .sidebar-left-section-container(data-testid="general-settings-theme-options")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Settings.ThemeSettings') }}
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="general-your-name-color"
            role="button"
            tabindex="0"
            @click="nameColorExpanded = !nameColorExpanded"
            @keydown.enter.prevent="nameColorExpanded = !nameColorExpanded"
            @keydown.space.prevent="nameColorExpanded = !nameColorExpanded"
          )
            .row-title-row.row-row
              .row-title {{ t('Settings.YourNameColor') }}
              .row-title.row-title-right
                span.general-name-color-pill(:class="peerColorClass(selectedNameColorId)") {{ selfProfile.name }}
            span.row-icon.tgico.brush {{ getIconContent('brush') }}
          .general-inline-panel(v-if="nameColorExpanded" data-testid="general-name-color-picker")
            button.general-name-color-swatch(
              v-for="colorId in PEER_NAME_COLOR_IDS"
              :key="colorId"
              type="button"
              :class="[peerColorClass(colorId), {'is-active': selectedNameColorId === colorId}]"
              :aria-label="`Color ${colorId + 1}`"
              @click="selectNameColor(colorId)"
            )

          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            data-testid="general-auto-night-mode"
            role="button"
            tabindex="0"
            @click="autoNightExpanded = !autoNightExpanded"
            @keydown.enter.prevent="autoNightExpanded = !autoNightExpanded"
            @keydown.space.prevent="autoNightExpanded = !autoNightExpanded"
          )
            .row-title-row.row-row
              .row-title {{ t('Settings.AutoNightMode') }}
              .row-title.row-title-right.general-row-value {{ currentAutoNightLabel }}
            span.row-icon.tgico.darkmode {{ getIconContent('darkmode') }}
          .general-inline-panel(v-if="autoNightExpanded")
            .general-segmented(role="radiogroup" :aria-label="t('Settings.AutoNightMode')")
              label.general-segmented__option(
                v-for="option in GENERAL_AUTO_NIGHT_OPTIONS"
                :key="option.value"
                :class="{'general-segmented__option--active': autoNightMode === option.value}"
                :data-testid="option.testId"
              )
                input.general-segmented__input(
                  type="radio"
                  name="general-auto-night"
                  :value="option.value"
                  :checked="autoNightMode === option.value"
                  :aria-label="t(option.langKey)"
                  @change="setAutoNightMode(option.value)"
                )
                span {{ t(option.langKey) }}

          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(
            role="button"
            tabindex="0"
            @click="fontFamilyExpanded = !fontFamilyExpanded"
            @keydown.enter.prevent="fontFamilyExpanded = !fontFamilyExpanded"
            @keydown.space.prevent="fontFamilyExpanded = !fontFamilyExpanded"
          )
            .row-title-row.row-row
              .row-title {{ t('Settings.FontFamily') }}
              .row-title.row-title-right.general-row-value {{ currentFontFamilyLabel }}
            span.row-icon.tgico.fontframe {{ getIconContent('fontframe') }}
          .general-inline-panel(v-show="fontFamilyExpanded")
            select#general-font-family-select.general-select(
              data-testid="general-font-family"
              :value="currentFontFamily"
              :aria-label="t('Settings.FontFamily')"
              @change="onFontFamilyChange"
            )
              option(v-for="option in GENERAL_FONT_FAMILIES" :key="option.value" :value="option.value") {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="general-settings-wallpaper")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Settings.ChatWallpaper') }}
          .general-wallpaper-row
            .general-wallpaper-preview(aria-hidden="true")
              .general-wallpaper-preview__bubble.general-wallpaper-preview__bubble--in
              .general-wallpaper-preview__bubble.general-wallpaper-preview__bubble--out
            button.general-wallpaper-action(
              type="button"
              data-testid="general-chat-background"
              @click="openChatBackground"
            ) {{ t('Settings.ChooseFromGallery') }}
          .general-cloud-themes
            .general-subsection-label {{ t('Settings.CloudThemes') }}
            ChatThemesPicker(
              data-testid="general-theme-picker"
              :selected-id="currentThemeState.id"
              :base-theme="currentThemeState.baseTheme"
              :recenter-on-base-change="true"
              @select="applyTheme"
            )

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
          InterfaceScaleControl(
            :settings="settings"
            :set-setting="setSetting"
            :t="t"
            toggle-test-id="general-default-interface-scale"
            slider-test-id="general-interface-scale-slider"
          )
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(data-testid="general-power-saving" @click="openPowerSaving")
            .row-title-row.row-row
              .row-title {{ t('LiteMode.EnableText') }}
              .row-title.row-title-right.row-title-right-secondary {{ liteModeStatus }}
            span.row-icon.tgico.animations {{ getIconContent('animations') }}

  .sidebar-left-section-container(v-if="IS_GEOLOCATION_SUPPORTED" data-testid="general-settings-distance")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('DistanceUnitsTitle') }}
          form
            label.row.row-with-padding.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_DISTANCE_UNITS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(type="radio" name="general-distance-unit" :value="option.value" :checked="settings.distanceUnit === option.value" :aria-label="t(option.langKey)" @change="setSetting(['distanceUnit'], option.value)")
                    .radio-field-main {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="general-settings-time")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('General.TimeFormat') }}
          form
            label.row.row-with-padding.row-clickable.hover-effect(v-for="option in GENERAL_TIME_FORMATS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(type="radio" name="general-time-format" :value="option.value" :checked="settings.timeFormat === option.value" :aria-label="t(option.langKey)" @change="setSetting(['timeFormat'], option.value)")
                    .radio-field-main {{ t(option.langKey) }}
              .row-subtitle-row.row-row
                .row-subtitle {{ timePreview(option.value) }}

  .sidebar-left-section-container(data-testid="general-settings-peer-ids")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          label.row.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('GeneralSettings.ShowPeerIds') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="general-show-peer-ids" :checked="!!settings?.showPeerIds" :aria-label="t('GeneralSettings.ShowPeerIds')" @change="setSetting(['showPeerIds'], $event.currentTarget.checked)")
                  .checkbox-toggle
                    .checkbox-toggle-circle
            .row-subtitle-row.row-row
              .row-subtitle {{ t('GeneralSettings.ShowPeerIdsInfo') }}

  .sidebar-left-section-container(data-testid="ugram-settings-message-tools")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.MessageTools.Section') }}
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.MessageTools.Forward') }}
          form
            label.row.row-with-padding.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_FORWARD_OPTIONS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(
                      type="radio"
                      name="ugram-forward-mode"
                      :value="option.value"
                      :checked="ugram.messageTools.forwardMode === option.value"
                      :aria-label="t(option.langKey)"
                      @change="setMessageTool('forwardMode', option.value)"
                    )
                    .radio-field-main {{ t(option.langKey) }}
          .row.no-subtitle
            .row-title-row.row-row
              .row-title {{ t('Ugram.MessageTools.Translation') }}
          form
            label.row.row-with-padding.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_TRANSLATION_OPTIONS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(
                      type="radio"
                      name="ugram-translation"
                      :value="option.value"
                      :checked="ugram.messageTools.translationProvider === option.value"
                      :aria-label="t(option.langKey)"
                      @change="setMessageTool('translationProvider', option.value)"
                    )
                    .radio-field-main {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="ugram-settings-appearance")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.Appearance.Section') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('Ugram.Appearance.EnhancedVisuals') }}
              .row-title.row-title-right
                .checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(
                    type="checkbox"
                    data-testid="ugram-appearance-local-extras"
                    :checked="ugram.appearance.localVisualExtras"
                    :aria-label="t('Ugram.Appearance.EnhancedVisuals')"
                    @change="setAppearance('localVisualExtras', $event.currentTarget.checked)"
                  )
                  .checkbox-toggle
                    .checkbox-toggle-circle

  .sidebar-left-section-container(data-testid="ugram-settings-ux-preset")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.UX.Section') }}
          .row
            .row-title-row.row-row
              .row-title {{ t('Ugram.UX.Preset') }}
            .row-subtitle-row.row-row
              .row-subtitle {{ t('Ugram.UX.Preset.Description') }}
          form
            label.row.row-with-padding.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_UX_PRESET_OPTIONS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(
                      type="radio"
                      name="ugram-ux-preset"
                      :value="option.value"
                      :checked="ugram.ux.preset === option.value"
                      :aria-label="t(option.langKey)"
                      @change="setUx('preset', option.value)"
                    )
                    .radio-field-main {{ t(option.langKey) }}
      .sidebar-left-section-caption {{ t('Ugram.UX.Caption') }}

  .sidebar-left-section-container(data-testid="ugram-settings-ux-density")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.UX.Density') }}
          form
            label.row.row-with-padding.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_UX_DENSITY_OPTIONS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(
                      type="radio"
                      name="ugram-ux-density"
                      :value="option.value"
                      :checked="ugram.ux.density === option.value"
                      :aria-label="t(option.langKey)"
                      @change="setUx('density', option.value)"
                    )
                    .radio-field-main {{ t(option.langKey) }}

  .sidebar-left-section-container(data-testid="ugram-settings-ux-motion")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('Ugram.UX.Motion') }}
          form
            label.row.row-with-padding.no-subtitle.row-clickable.hover-effect(v-for="option in GENERAL_UX_MOTION_OPTIONS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(
                      type="radio"
                      name="ugram-ux-motion"
                      :value="option.value"
                      :checked="ugram.ux.motion === option.value"
                      :aria-label="t(option.langKey)"
                      @change="setUx('motion', option.value)"
                    )
                    .radio-field-main {{ t(option.langKey) }}
</template>

<style scoped>
.general-theme-cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-1);
}

.theme-card {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-1-5);
  cursor: pointer;
  user-select: none;
}

.theme-card__input {
  position: absolute;
  opacity: 0;
  width: var(--ds-space-px);
  height: var(--ds-space-px);
  pointer-events: none;
}

.theme-card__preview {
  position: relative;
  width: 100%;
  aspect-ratio: 4 / 5;
  border-radius: var(--ds-radius-lg);
  padding: var(--ds-space-2);
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  gap: var(--ds-space-1-5);
  background: var(--theme-card-bg);
  border: 2px solid var(--ds-border-subtle);
  box-sizing: border-box;
  transition: border-color var(--ds-duration-fast) var(--ds-ease-standard), box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.theme-card--selected .theme-card__preview {
  border-color: var(--theme-card-accent, var(--ds-accent-telegram));
  box-shadow: var(--ds-ring-accent);
}

.theme-card--classic {
  --theme-card-bg: var(--ds-theme-preview-classic-bg);
  --theme-card-in: var(--ds-theme-preview-classic-in);
  --theme-card-out: var(--ds-theme-preview-classic-out);
  --theme-card-accent: var(--ds-theme-preview-classic-accent);
}

.theme-card--day {
  --theme-card-bg: var(--ds-theme-preview-day-bg);
  --theme-card-in: var(--ds-theme-preview-day-in);
  --theme-card-out: var(--ds-theme-preview-day-out);
  --theme-card-accent: var(--ds-theme-preview-day-accent);
}

.theme-card--tinted {
  --theme-card-bg: var(--ds-theme-preview-tinted-bg);
  --theme-card-in: var(--ds-theme-preview-tinted-in);
  --theme-card-out: var(--ds-theme-preview-tinted-out);
  --theme-card-accent: var(--ds-theme-preview-tinted-accent);
}

.theme-card--night {
  --theme-card-bg: var(--ds-theme-preview-night-bg);
  --theme-card-in: var(--ds-theme-preview-night-in);
  --theme-card-out: var(--ds-theme-preview-night-out);
  --theme-card-accent: var(--ds-theme-preview-night-accent);
}

.theme-card__bubble {
  height: var(--ds-space-3);
  border-radius: var(--ds-radius-pill);
}

.theme-card__bubble--in {
  width: 68%;
  align-self: flex-start;
  background: var(--theme-card-in);
}

.theme-card__bubble--out {
  width: 62%;
  align-self: flex-end;
  background: var(--theme-card-out);
}

.theme-card__radio {
  margin-top: auto;
  align-self: center;
  width: var(--ds-space-4);
  height: var(--ds-space-4);
  border-radius: var(--ds-radius-pill);
  border: 2px solid var(--ds-on-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ds-surface-subtle);
}

.theme-card--selected .theme-card__radio {
  background: var(--theme-card-accent, var(--ds-accent-telegram));
  border-color: var(--ds-on-accent);
}

.theme-card__radio-dot {
  width: var(--ds-space-1-5);
  height: var(--ds-space-1-5);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-on-accent);
  opacity: 0;
  transition: opacity var(--ds-duration-fast) var(--ds-ease-standard);
}

.theme-card--selected .theme-card__radio-dot {
  opacity: 1;
}

.theme-card__label {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
  text-align: center;
}

.theme-card--selected .theme-card__label {
  color: var(--ds-accent-telegram);
}

.general-row-value {
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
}

.general-name-color-pill {
  display: inline-flex;
  align-items: center;
  max-width: var(--ds-label-max-width);
  padding: var(--ds-space-0-5) var(--ds-space-2-5);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-semibold);
  color: var(--peer-color-color, var(--ds-accent-telegram));
  background: var(--peer-color-bg, var(--ds-surface-accent-subtle));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.general-inline-panel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-1) var(--ds-space-4) var(--ds-space-3) var(--ds-space-16);
}

.general-name-color-swatch {
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  border-radius: var(--ds-radius-pill);
  border: 2px solid transparent;
  background: var(--peer-color-color, var(--ds-accent-telegram));
  cursor: pointer;
}

.general-name-color-swatch.is-active {
  border-color: var(--ds-on-accent);
  box-shadow: var(--ds-ring-accent);
}

.general-wallpaper-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-3-5);
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-3);
}

.general-wallpaper-preview {
  width: var(--ds-space-14);
  height: var(--ds-space-16);
  flex: 0 0 auto;
  border-radius: var(--ds-radius-md);
  padding: var(--ds-space-1-5);
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--ds-space-1);
  background: var(--ds-surface-subtle);
  border: 1px solid var(--ds-border-subtle);
  box-sizing: border-box;
}

.general-wallpaper-preview__bubble {
  height: var(--ds-space-2);
  border-radius: var(--ds-radius-pill);
}

.general-wallpaper-preview__bubble--in {
  width: 66%;
  background: var(--message-background-color, var(--ds-surface-elevated));
}

.general-wallpaper-preview__bubble--out {
  width: 60%;
  align-self: flex-end;
  background: var(--light-filled-message-out-primary-color, var(--ds-accent-telegram));
}

.general-wallpaper-action {
  border: 0;
  background: transparent;
  padding: var(--ds-space-1) 0;
  color: var(--ds-accent-telegram);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
  font-weight: var(--ds-weight-medium);
  cursor: pointer;
}

.general-wallpaper-action:hover,
.general-wallpaper-action:focus-visible {
  text-decoration: underline;
}

.general-cloud-themes {
  padding-top: var(--ds-space-2);
}

.general-subsection-label {
  padding: var(--ds-space-1) var(--ds-space-4) var(--ds-space-1-5);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-semibold);
  color: var(--ds-text-secondary);
}

.general-control-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-3);
  padding: var(--ds-space-2-5) var(--ds-space-4);
}

.general-control-label {
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
  color: var(--ds-text-primary);
}

.general-segmented {
  display: inline-flex;
  align-items: center;
  padding: var(--ds-space-0-5);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
  border: 1px solid var(--ds-border-subtle);
  gap: var(--ds-space-0-5);
}

.general-segmented__option {
  position: relative;
  padding: var(--ds-space-1) var(--ds-space-2-5);
  border-radius: var(--ds-radius-sm);
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
  cursor: pointer;
  user-select: none;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard), color var(--ds-duration-fast) var(--ds-ease-standard);
}

.general-segmented__option--active {
  background: var(--ds-accent-telegram);
  color: var(--ds-on-accent);
}

.general-segmented__input {
  position: absolute;
  opacity: 0;
  width: var(--ds-space-px);
  height: var(--ds-space-px);
  pointer-events: none;
}

.general-select {
  min-width: var(--ds-select-min-width);
  height: var(--ds-control-xl);
  padding-inline: var(--ds-space-2-5);
  border-radius: var(--ds-radius-md);
  border: 1px solid var(--ds-border-subtle);
  background: var(--ds-surface-elevated);
  color: var(--ds-text-primary);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  cursor: pointer;
}
</style>
