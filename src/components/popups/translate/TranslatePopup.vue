<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {toastNew} from '@components/toast';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import {createTranslatePopupModel} from './translatePopupController';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const model = createTranslatePopupModel(props.popupProps);
const snapshot = ref(model.getSnapshot());
const originalContent = ref();
const translationContent = ref();
const languageOpen = ref(false);
const languageVersion = ref(0);
const unsubscribe = model.subscribe(value => snapshot.value = value);
const lifecycle = createAdapterLifecycle();
i18n.subscribe(() => languageVersion.value++, lifecycle);

const languages = computed(() => {
  languageVersion.value;
  return (props.popupProps.languages || []).map(value => ({value, label: model.getLanguageLabel(value)}));
});
const title = computed(() => {
  languageVersion.value;
  return i18n.t('Translate');
});
const originalTitle = computed(() => {
  languageVersion.value;
  return `${i18n.t('AiEditor.TranslateFrom')}: ${model.getLanguageLabel(snapshot.value.detectedLanguage)}`;
});
const resultTitle = computed(() => {
  languageVersion.value;
  return `${i18n.t('AiEditor.TranslateTo')}: ${model.getLanguageLabel(snapshot.value.language)}`;
});

function renderContent(target, value) {
  if(!target) return;
  target.replaceChildren();
  if(value) target.append(wrapRichText(value.text || '', {entities: value.entities || [], textColor: 'primary-text-color'}));
}

function handleContentClick(event) {
  const link = event.target.closest('a');
  if(!link || link.classList.contains('timestamp')) return;
  props.controller.requestClose();
}

async function copyTranslation() {
  if(await model.copyTranslation()) toastNew({langPackKey: 'TextCopied'});
  else toastNew({langPackKey: 'TextCopyFailed'});
}

async function selectLanguage(value) {
  languageOpen.value = false;
  await model.selectLanguage(value);
}

async function close() {
  props.controller.requestClose();
}

watch(() => snapshot.value.original, (value) => {
  renderContent(originalContent.value, value);
});

watch(() => snapshot.value.translation, (value) => {
  renderContent(translationContent.value, value);
});

onMounted(async() => {
  await nextTick();
  renderContent(originalContent.value, snapshot.value.original);
  renderContent(translationContent.value, snapshot.value.translation);
  await model.translate();
});

onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
  model.dispose();
});
</script>

<template lang="pug">
.translate-popup(data-testid="translate-popup")
  PopupLayout.popup-container.translate-container(
    role="dialog"
    aria-modal="true"
    gap="sm"
  )
    template(#header="")
      header.translate-header
        Button.btn-icon.popup-close(variant="subtle" size="md" icon="close" icon-size="lg" icon-only :aria-label="i18n.t('Close')" @click="close")
        h2.popup-title {{ title }}
    Section.translate-card(variant="card" :padded="false")
      .translate-section
        SectionHeader.translate-section-title(variant="muted" :title="originalTitle")
        .translate-rich-text(ref="originalContent" @click="handleContentClick")
      .translate-divider
      .translate-section
        SectionHeader.translate-section-title(variant="muted" :title="resultTitle")
          template(#trailing="")
            Button.btn-icon.translate-copy(
              variant="subtle"
              size="sm"
              icon="copy"
              icon-size="md"
              icon-only
              :disabled="!snapshot.translation || snapshot.loading"
              :aria-label="i18n.t('Copy')"
              @click="copyTranslation"
            )
        Button.translate-language-button(variant="ghost" size="xs" @click="languageOpen = !languageOpen") {{ model.getLanguageLabel(snapshot.language) }}
        .translate-language-menu(v-if="languageOpen" role="listbox")
          Button.translate-language-option(
            v-for="language in languages"
            :key="language.value"
            variant="subtle"
            size="sm"
            full-width
            role="option"
            :aria-selected="language.value === snapshot.language"
            @click="selectLanguage(language.value)"
          ) {{ language.label }}
        .translate-rich-text(ref="translationContent" @click="handleContentClick")
        StateBlock(v-if="snapshot.loading" kind="loading" compact :message="i18n.t('Loading')")
        StateBlock(v-if="snapshot.error" kind="error" compact :message="i18n.t('Translate.Error')")
    template(#footer="")
      Button.translate-ok(variant="primary" size="lg" full-width @click="close") {{ i18n.t('OK') }}
</template>

<style scoped>
.translate-popup {
  --popup-min-width: var(--ds-size-400);
  --popup-max-width: var(--ds-size-400);
}

.translate-container {
  padding: 0 0 var(--ds-space-4);
  max-height: min(var(--ds-size-800), 100%);
}

.translate-header {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-3) var(--ds-space-5) var(--ds-space-3-5);
  margin-bottom: 0;
}

.translate-card {
  margin-inline: var(--ds-space-3);
  border-radius: var(--ds-radius-3xl);
}

.translate-section {
  padding: var(--ds-space-2) var(--ds-space-4);
}

.translate-section-title {
  padding: 0 0 var(--ds-space-2);
}

.translate-rich-text {
  min-height: var(--ds-space-6);
  color: var(--primary-text-color);
  font-size: var(--type-body-size);
  line-height: var(--ds-leading-ratio-normal);
  overflow-wrap: anywhere;
}

.translate-divider {
  height: var(--ds-space-px);
  background: var(--border-color);
}

.translate-copy {
  flex: 0 0 auto;
}

.translate-language-button {
  min-height: auto;
  margin: 0 0 var(--ds-space-2);
  padding: 0;
}

.translate-language-menu {
  display: grid;
  max-height: var(--ds-size-192);
  margin: 0 0 var(--ds-space-2);
  overflow: auto;
  border-radius: var(--ds-radius-lg);
  background: var(--background-color);
}

.translate-language-option {
  justify-content: flex-start;
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: 0;
  color: var(--primary-text-color);
  text-align: start;
}

.translate-language-option:hover,
.translate-language-option[aria-selected='true'] {
  background: var(--light-secondary-text-color);
}

.translate-ok {
  margin-inline: var(--ds-space-3);
  border-radius: var(--ds-radius-pill);
}
</style>
