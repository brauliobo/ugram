<script setup>var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import confirmationPopup from '@components/confirmationPopup';
import Icon from '@components/icon';
import rootScope from '@lib/rootScope';
import { applyArchiveSettings, archiveSettingsEqual, createArchiveSettingsDraft, readArchiveSettings } from '@components/vueTabs/archiveSettingsModel';
import { createAdapterLifecycle, createI18nAdapter, createManagerAccess, subscribeToRootScopeEvent } from '@/vue/adapters';
const props = defineProps({
    tab: { type: Object, required: true }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const managerAccess = createManagerAccess();
const privacyManager = managerAccess.get('appPrivacyManager');
const globalPrivacy = ref();
const draft = reactive(createArchiveSettingsDraft());
const initialValues = ref(createArchiveSettingsDraft());
const isReady = ref(false);
const isSaving = ref(false);
const isPremium = ref(rootScope.getPremium());
const languageVersion = ref(0);
let saveButton;
i18nAdapter.subscribe(() => {
    languageVersion.value += 1;
}, lifecycle);
subscribeToRootScopeEvent('premium_toggle', (value) => {
    isPremium.value = value;
}, lifecycle);
const hasChanges = computed(() => !archiveSettingsEqual(draft, initialValues.value));
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function getChecked(event) {
    return event.currentTarget.checked;
}
function setDraftValue(key, value) {
    draft[key] = value;
}
function loadSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        try {
            const settings = yield privacyManager.getGlobalPrivacySettings();
            if (lifecycle.disposed)
                return;
            globalPrivacy.value = settings;
            const nextDraft = readArchiveSettings(settings);
            Object.assign(draft, nextDraft);
            initialValues.value = Object.assign({}, nextDraft);
            isReady.value = true;
        }
        catch (error) {
            console.error('Failed to load archive settings', error);
        }
    });
}
function saveSettings() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!globalPrivacy.value || !hasChanges.value || isSaving.value)
            return;
        isSaving.value = true;
        try {
            const settings = applyArchiveSettings(globalPrivacy.value, draft);
            yield privacyManager.setGlobalPrivacySettings(settings);
            globalPrivacy.value = settings;
            const savedDraft = readArchiveSettings(settings);
            Object.assign(draft, savedDraft);
            initialValues.value = Object.assign({}, savedDraft);
            props.tab.close();
        }
        finally {
            isSaving.value = false;
        }
    });
}
function confirmClose() {
    return __awaiter(this, void 0, void 0, function* () {
        if (!hasChanges.value)
            return;
        const saveButtonOptions = { langKey: 'Save' };
        try {
            yield confirmationPopup({
                titleLangKey: 'UnsavedChanges',
                descriptionLangKey: 'UnsavedChangesDescription.Archive',
                button: saveButtonOptions,
                buttons: [
                    saveButtonOptions,
                    { isCancel: true, langKey: 'Discard' }
                ],
                rejectWithReason: true
            });
        }
        catch (reason) {
            const rejectReason = reason;
            if (rejectReason === 'closed')
                throw new Error();
            return true;
        }
        yield saveSettings();
        return true;
    });
}
function updateSaveButton() {
    if (!saveButton)
        return;
    saveButton.classList.toggle('hide', !hasChanges.value);
    saveButton.disabled = isSaving.value;
    saveButton.setAttribute('aria-label', t('Save'));
}
watch([hasChanges, isSaving, languageVersion], updateSaveButton, { immediate: true });
onMounted(() => {
    saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'btn-icon blue';
    saveButton.dataset.testid = 'archive-settings-save';
    saveButton.append(Icon('check'));
    saveButton.addEventListener('click', () => void saveSettings());
    props.tab.header.append(saveButton);
    props.tab.setConfirmationGuard(confirmClose);
    void loadSettings();
});
onBeforeUnmount(() => {
    props.tab.setConfirmationGuard();
    saveButton === null || saveButton === void 0 ? void 0 : saveButton.remove();
    lifecycle.dispose();
});</script>

<template lang="pug">
div.archive-settings(data-testid="archive-settings" :aria-busy="!isReady")
  template(v-if="isReady")
    .sidebar-left-section-container(data-testid="archive-settings-unmuted")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('ArchiveSettings.UnmutedChats.Title') }}
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t('ArchiveSettings.UnmutedChats.Action') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      data-testid="archive-settings-keep-unmuted"
                      :checked="draft.keepArchivedUnmutedChats"
                      :aria-label="t('ArchiveSettings.UnmutedChats.Action')"
                      @change="setDraftValue('keepArchivedUnmutedChats', getChecked($event))"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('ArchiveSettings.UnmutedChats.Description') }}

    .sidebar-left-section-container(v-if="!draft.keepArchivedUnmutedChats" data-testid="archive-settings-folders")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('ArchiveSettings.FolderChats.Title') }}
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t('ArchiveSettings.FolderChats.Action') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      data-testid="archive-settings-keep-folders"
                      :checked="draft.keepArchiveFromFolders"
                      :aria-label="t('ArchiveSettings.FolderChats.Action')"
                      @change="setDraftValue('keepArchiveFromFolders', getChecked($event))"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('ArchiveSettings.FolderChats.Description') }}

    .sidebar-left-section-container(v-if="isPremium" data-testid="archive-settings-new-chats")
      .sidebar-left
        .sidebar-left-section
          .sidebar-left-section-content
            .sidebar-left-h2.sidebar-left-section-name {{ t('ArchiveSettings.NewChats.Title') }}
            label.row.no-subtitle.row-clickable.hover-effect
              .row-title-row.row-row
                .row-title {{ t('ArchiveSettings.NewChats.Action') }}
                .row-title.row-title-right
                  label.checkbox-field.checkbox-field-toggle
                    input.checkbox-field-input(
                      type="checkbox"
                      data-testid="archive-settings-new-chats-toggle"
                      :checked="draft.archiveNonContactChats"
                      :aria-label="t('ArchiveSettings.NewChats.Action')"
                      @change="setDraftValue('archiveNonContactChats', getChecked($event))"
                    )
                    .checkbox-toggle
                      .checkbox-toggle-circle
      .sidebar-left-section-caption.sidebar-left-section-content {{ t('ArchiveSettings.NewChats.Description') }}
</template>
