<script setup lang="ts">
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {LangPackKey} from '@lib/langPack';
import type {ConfirmationPopupRejectReason} from '@components/confirmationPopup';
import Icon, {getIconContent} from '@components/icon';
import radioStyles from '@components/staticRadio.module.scss';
import PasscodeLottie from '@components/vueTabs/PasscodeLottie.vue';
import type {VueTabBridge} from '@components/vueTabs/scaffoldVueTab';
import {
  createAutoDeleteMessagesController,
  getAutoDeleteOptionLabel,
  type AutoDeleteMessagesManagers,
  type AutoDeleteMessagesTabPayload,
  type AutoDeleteOption
} from '@components/vueTabs/autoDeleteMessagesModel';
import {createAdapterLifecycle, createI18nAdapter, createManagerAccess} from '@/vue/adapters';

const props = defineProps<{
  tab: VueTabBridge,
  payload: AutoDeleteMessagesTabPayload,
  managers?: AutoDeleteMessagesManagers
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const period = ref(props.payload.period);
const isSaving = ref(false);
let saveButton: HTMLButtonElement;

const privacyManager = props.managers?.appPrivacyManager || createManagerAccess().get('appPrivacyManager');
const controller = createAutoDeleteMessagesController({
  initialPeriod: props.payload.period,
  saveDefaultPeriod: (value) => privacyManager.setDefaultAutoDeletePeriod(value),
  onSaved: props.payload.onSaved
});
period.value = controller.getPeriod();

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

function t(key: LangPackKey) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const hasChanges = computed(() => {
  period.value;
  return controller.hasChanges();
});
const options = computed(() => {
  period.value;
  return controller.getOptions().map((option) => ({
    ...option,
    label: getAutoDeleteOptionLabel(option, t('Off'))
  }));
});

function setPeriod(value: number) {
  controller.setPeriod(value);
  period.value = controller.getPeriod();
}

async function openCustomTimePopup() {
  const {showAutoDeleteMessagesCustomTimePopup} = await import('@components/vueTabs/autoDeleteMessagesCustomTimePopup');
  if(lifecycle.disposed) return;

  showAutoDeleteMessagesCustomTimePopup({
    descriptionLangKey: 'AutoDeleteMessages.InfoDefault',
    period: period.value,
    onFinish: setPeriod
  });
}

async function saveSettings() {
  if(!hasChanges.value || isSaving.value) return;

  isSaving.value = true;
  try {
    await controller.save();
    props.tab.close();
  } finally {
    isSaving.value = false;
  }
}

async function confirmClose() {
  if(!hasChanges.value) return;

  const {default: confirmationPopup} = await import('@components/confirmationPopup');
  if(lifecycle.disposed) return;

  const saveButtonOptions = {langKey: 'Save' as const};
  try {
    await confirmationPopup({
      titleLangKey: 'UnsavedChanges',
      descriptionLangKey: 'UnsavedChangesDescription.Privacy',
      button: saveButtonOptions,
      buttons: [
        saveButtonOptions,
        {isCancel: true, langKey: 'Discard'}
      ],
      rejectWithReason: true
    });
  } catch(reason) {
    if(reason as ConfirmationPopupRejectReason === 'closed') throw new Error();
    return;
  }

  await saveSettings();
  return true;
}

function handleOptionKeydown(event: KeyboardEvent, option: AutoDeleteOption) {
  if(event.key !== 'Enter' && event.key !== ' ') return;

  event.preventDefault();
  setPeriod(option.value);
}

function updateSaveButton() {
  if(!saveButton) return;

  saveButton.classList.toggle('hide', !hasChanges.value);
  saveButton.disabled = isSaving.value;
  saveButton.setAttribute('aria-label', t('Save'));
}

watch([hasChanges, isSaving, languageVersion], updateSaveButton, {immediate: true});

onMounted(() => {
  saveButton = document.createElement('button');
  saveButton.type = 'button';
  saveButton.className = 'btn-icon blue';
  saveButton.dataset.testid = 'auto-delete-messages-save';
  saveButton.append(Icon('check'));
  saveButton.addEventListener('click', () => void saveSettings());
  props.tab.header.append(saveButton);
  props.tab.setConfirmationGuard(confirmClose);
});

onBeforeUnmount(() => {
  props.tab.setConfirmationGuard();
  saveButton?.remove();
  controller.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.auto-delete-messages-settings(data-testid="auto-delete-messages-settings")
  .auto-delete-messages-space(style="padding-top: 1rem")
  PasscodeLottie(name="UtyanDisappear" :size="100")
  .auto-delete-messages-space(style="padding-top: 2rem")

  .sidebar-left-section-container(data-testid="auto-delete-messages-section")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          .sidebar-left-h2.sidebar-left-section-name {{ t('AutoDeleteMessages.SectionTitle') }}
          div.row.row-with-padding.row-clickable.hover-effect(
            v-for="option in options"
            :key="option.value"
            role="radio"
            tabindex="0"
            data-testid="auto-delete-option"
            :data-value="option.value"
            :aria-checked="period === option.value"
            @click="setPeriod(option.value)"
            @keydown="handleOptionKeydown($event, option)"
          )
            span(:class="[radioStyles.Radio, radioStyles.floating, 'offset-left', period === option.value ? radioStyles.checked : '']")
            .row-title-row.row-row
              .row-title {{ option.label }}
          div.row.row-with-icon.no-subtitle.row-clickable.hover-effect.auto-delete-messages-custom-option(
            data-testid="auto-delete-custom-option"
            role="button"
            tabindex="0"
            @click="openCustomTimePopup"
            @keydown.enter="openCustomTimePopup"
            @keydown.space.prevent="openCustomTimePopup"
          )
            span.tgico.row-icon.tools {{ getIconContent('tools') }}
            .row-title-row.row-row
              .row-title {{ t('AutoDeleteMessages.SetOtherTime') }}
    .sidebar-left-section-caption.sidebar-left-section-content {{ t('AutoDeleteMessages.SectionCaption') }}
</template>
