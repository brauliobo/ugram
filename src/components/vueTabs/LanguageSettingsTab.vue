<script setup vapor>import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import I18n, {join} from '@lib/langPack';
import {pickLanguage} from '@components/chat/translation';
import PopupPremium from '@components/popups/premium';
import rootScope from '@lib/rootScope';
import {createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, subscribeToRootScopeEvent} from '@/vue/adapters';
import StandardSearchInput from '@/vue/common/StandardSearchInput.vue';
import {createLanguageOptions, createLanguageOptionsFromCatalog, filterLanguageOptions, getDoNotTranslateLanguages, isLanguageCodeSelected} from '@components/vueTabs/languageSettingsModel';
const settingsAdapter = createAppSettingsAdapter();
const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const settings = shallowRef(settingsAdapter.getSnapshot());
const searchQuery = ref('');
const languageVersion = ref(0);
const premium = ref(rootScope.premium);
const loadingLanguageCode = ref('');
const languageLoadError = ref(false);
const languageCatalog = ref([]);
settingsAdapter.subscribe(({settings: nextSettings}) => {
    settings.value = nextSettings;
}, lifecycle);
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
subscribeToRootScopeEvent('premium_toggle', (value) => {
    premium.value = value;
}, lifecycle);
onBeforeUnmount(() => lifecycle.dispose());
onMounted(() => {
    const manager = rootScope.managers?.appLangPackManager;
    if(!manager) {
        return;
    }
    void manager.getLanguages().then((languages) => {
        if(Array.isArray(languages)) {
            languageCatalog.value = languages;
        }
    }).catch(() => {
        // The local catalog remains usable when the server is unavailable.
    });
});
const isRTL = computed(() => {
    languageVersion.value;
    return i18nAdapter.getSnapshot().isRTL;
});
const languageOptions = computed(() => {
    languageVersion.value;
    if(languageCatalog.value.length) {
        return createLanguageOptionsFromCatalog((key) => i18nAdapter.t(key), languageCatalog.value);
    }
    return createLanguageOptions((key) => i18nAdapter.t(key));
});
const filteredLanguageOptions = computed(() => filterLanguageOptions(languageOptions.value, searchQuery.value));
const selectedLanguageCode = computed(() => {
    languageVersion.value;
    const snapshot = i18nAdapter.getSnapshot();
    return snapshot.appliedLanguageCode || snapshot.languageCode || snapshot.normalizedLanguageCode;
});
const doNotTranslateLanguages = computed(() => {
    languageVersion.value;
    const snapshot = i18nAdapter.getSnapshot();
    return getDoNotTranslateLanguages(settings.value.translations.doNotTranslate, snapshot.normalizedLanguageCode || selectedLanguageCode.value);
});
const doNotTranslateLabel = computed(() => {
    const languages = doNotTranslateLanguages.value;
    if(languages.length >= 3) {
        return i18nAdapter.t('Languages', [languages.length]);
    }
    return join(languages.map((code) => translateLanguage(code)), false, true);
});
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function translateLanguage(code) {
    return i18nAdapter.t(`Language.${code}`);
}
function setTranslationSetting(key, value) {
    void settingsAdapter.setPath(['translations', key], value);
    settings.value = settingsAdapter.getSnapshot();
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function showPremium() {
    PopupPremium.show({feature: 'translations'});
}
function onPremiumOnlyRowClick(event) {
    if(!premium.value) {
        event.preventDefault();
        showPremium();
    }
}
async function openDoNotTranslatePicker() {
    try {
        const languages = await pickLanguage(true, doNotTranslateLanguages.value);
        setTranslationSetting('doNotTranslate', languages);
    }
    catch(_a) {
        // Closing the picker is a normal cancellation.
    }
}
async function selectLanguage(code) {
    if(loadingLanguageCode.value) {
        return;
    }
    languageLoadError.value = false;
    loadingLanguageCode.value = code;
    try {
        await I18n.getLangPackAndApply(code, true);
    }
    catch(_a) {
        languageLoadError.value = true;
    }
    finally {
        loadingLanguageCode.value = '';
    }
}
</script>

<template lang="pug">
div.language-settings(data-testid="language-settings" :dir="isRTL ? 'rtl' : 'ltr'" :data-language-load-error="languageLoadError ? 'true' : 'false'")
  .sidebar-left-section-container(data-testid="language-translation-settings")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('TranslateMessages') }}
          label.row.no-subtitle.row-clickable.hover-effect
            .row-title-row.row-row
              .row-title {{ t('ShowTranslateButton') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="language-show-translate-menu" :checked="settings.translations.showInMenu" :aria-label="t('ShowTranslateButton')" @change="setTranslationSetting('showInMenu', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          label.row.no-subtitle.row-clickable.hover-effect(:class="{'is-disabled': !premium}" @click="onPremiumOnlyRowClick")
            .row-title-row.row-row
              .row-title {{ t('ShowTranslateChatButton') }}
              .row-title.row-title-right
                label.checkbox-field.checkbox-field-toggle
                  input.checkbox-field-input(type="checkbox" data-testid="language-show-translate-chat" :checked="settings.translations.enabled" :disabled="!premium" :aria-label="t('ShowTranslateChatButton')" @change="setTranslationSetting('enabled', getChecked($event))")
                  .checkbox-toggle
                    .checkbox-toggle-circle
          button.row.no-subtitle.row-clickable.hover-effect(type="button" data-testid="language-do-not-translate" v-if="settings.translations.enabled" @click="openDoNotTranslatePicker")
            .row-title-row.row-row
              .row-title {{ t('DoNotTranslate') }}
              .row-title.row-title-right.row-title-right-secondary {{ doNotTranslateLabel }}
        .sidebar-left-section-caption(v-if="premium") {{ t('Translation.DoNotShow') }}
        button.sidebar-left-section-caption.link(v-else type="button" @click="showPremium") {{ t('Language.TranslateMessages.Channel.Premium') }}

  .sidebar-left-section-container(data-testid="language-list-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .language-search
            StandardSearchInput(
              v-model="searchQuery"
              input-test-id="language-search"
              :placeholder="t('Search')"
              :aria-label="t('Search')"
            )
          form.language-list(data-testid="language-list")
            label.row.row-with-padding.row-clickable.hover-effect(v-for="option in filteredLanguageOptions" :key="option.code" :data-testid="'language-option-' + option.code")
              .row-title-row.row-row
                .row-title
                  .radio-field
                    input(type="radio" name="language" :value="option.code" :checked="isLanguageCodeSelected(option.code, selectedLanguageCode)" :disabled="!!loadingLanguageCode" :aria-label="option.name" @change="selectLanguage(option.code)")
                    .radio-field-main {{ option.name }}
              .row-subtitle-row.row-row
                .row-subtitle {{ option.nativeName }}
</template>
