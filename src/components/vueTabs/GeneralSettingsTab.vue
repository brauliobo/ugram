<script setup vapor>import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import ChatThemesPicker from '@components/vueTabs/ChatThemesPicker.vue';
import ChatBackgroundStore from '@lib/chatBackgroundStore';
import appDownloadManager from '@lib/appDownloadManager';
import eachMinute from '@helpers/eachMinute';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import themeController from '@helpers/themeController';
import IS_GEOLOCATION_SUPPORTED from '@environment/geolocationSupport';
import {getIconContent} from '@components/icon';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import {GENERAL_DISTANCE_UNITS, GENERAL_TEXT_SIZE_MAX, GENERAL_TEXT_SIZE_MIN, GENERAL_THEME_VARIANTS, GENERAL_TIME_FORMATS, formatTimePreview, getAccentCircleStyle, getAccentPickerState, getLiteModeStatusKey, getTextSizeProgress} from '@components/vueTabs/generalSettingsModel';
const props = defineProps({
    tab: {type: Object, required: true},
    openChatBackground: {type: Function, required: true},
    openPowerSaving: {type: Function, required: true}
});
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const languageVersion = ref(0);
const themeVersion = ref(0);
const now = ref(new Date());
const accentPickerHost = ref();
let cancelTimeUpdates;
function readThemeState() {
    var _a;
    const theme = themeController.getTheme();
    return {
        id: String((_a = theme.id) !== null && _a !== void 0 ? _a : ''),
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
    cancelTimeUpdates === null || cancelTimeUpdates === void 0 ? void 0 : cancelTimeUpdates();
});
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
const currentThemeState = computed(() => {
    themeVersion.value;
    return readThemeState();
});
const accentState = computed(() => getAccentPickerState({id: currentThemeState.value.id}, currentThemeState.value.baseTheme));
const isTinted = computed(() => {
    themeVersion.value;
    return themeController.getResolvedThemeName() === 'tinted';
});
const textSizeProgress = computed(() => getTextSizeProgress(settings.value.messagesTextSize));
const liteModeStatus = computed(() => {
    languageVersion.value;
    return i18nAdapter.t(getLiteModeStatusKey(!!settings.value.liteMode.all));
});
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
    const active = container === null || container === void 0 ? void 0 : container.querySelector('.accent-circle--active');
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
          .row.row-with-padding.row-with-icon.no-subtitle.row-clickable.hover-effect(data-testid="general-power-saving" @click="openPowerSaving")
            .row-title-row.row-row
              .row-title {{ t('LiteMode.EnableText') }}
              .row-title.row-title-right.row-title-right-secondary {{ liteModeStatus }}
            span.row-icon.tgico.animations {{ getIconContent('animations') }}

  .sidebar-left-section-container(data-testid="general-settings-theme")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('ColorTheme') }}
          ChatThemesPicker(data-testid="general-theme-picker" :selected-id="currentThemeState.id" :base-theme="currentThemeState.baseTheme" :recenter-on-base-change="true" @select="applyTheme")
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
            label.row.row-with-padding.row-clickable.hover-effect(v-for="option in GENERAL_TIME_FORMATS" :key="option.value" :data-testid="option.testId")
              .row-title-row.row-row
                .row-title
                  label.radio-field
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
</template>
