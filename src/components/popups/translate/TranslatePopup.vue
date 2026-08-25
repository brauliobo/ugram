<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {toastNew} from '@components/toast';
import styles from './translate.module.scss';
import bodyStyles from './bodyContent.module.scss';
import {createTranslatePopupModel} from './translatePopupController';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const model = createTranslatePopupModel(props.popupProps, props.controller.managers);
const snapshot = ref(model.getSnapshot());
const originalContent = ref();
const translationContent = ref();
const languageOpen = ref(false);
const languageVersion = ref(0);
const unsubscribe = model.subscribe(value => snapshot.value = value);
const unsubscribeI18n = i18n.subscribe(() => languageVersion.value++);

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

onMounted(async() => {
  await nextTick();
  renderContent(originalContent.value, snapshot.value.original);
  renderContent(translationContent.value, snapshot.value.translation);
  await model.translate();
});

onBeforeUnmount(() => {
  unsubscribe();
  unsubscribeI18n();
  model.dispose();
});

const closeIcon = getIconContent('close');
const copyIcon = getIconContent('copy');
</script>

<template lang="pug">
div(:class="[styles.popup, 'translate-popup']" data-testid="translate-popup")
  div(:class="[styles.container, 'popup-container']" role="dialog" aria-modal="true")
    header(:class="styles.header")
      button.btn-icon.popup-close(type="button" :aria-label="i18n.t('Close')" @click="close")
        span.tgico(aria-hidden="true") {{ closeIcon }}
      h2.popup-title {{ title }}
    div(:class="bodyStyles.bodyContent")
      div(:class="bodyStyles.scrollable")
        section(:class="bodyStyles.card")
          div(:class="bodyStyles.contentPadding")
            h3(:class="bodyStyles.sectionTitle") {{ originalTitle }}
            div(:class="bodyStyles.richText" ref="originalContent" @click="handleContentClick")
          div(:class="bodyStyles.divider")
          div(:class="bodyStyles.contentPadding")
            div(:class="bodyStyles.resultHeader")
              h3(:class="bodyStyles.sectionTitle") {{ resultTitle }}
              button.btn-icon(:class="bodyStyles.copyButton" type="button" :disabled="!snapshot.translation || snapshot.loading" :aria-label="i18n.t('Copy')" @click="copyTranslation")
                span.tgico(aria-hidden="true") {{ copyIcon }}
            button(:class="bodyStyles.languageButton" type="button" @click="languageOpen = !languageOpen") {{ model.getLanguageLabel(snapshot.language) }}
            div(v-if="languageOpen" :class="bodyStyles.languageMenu" role="listbox")
              button(v-for="language in languages" :key="language.value" type="button" role="option" :aria-selected="language.value === snapshot.language" @click="selectLanguage(language.value)") {{ language.label }}
            div(:class="bodyStyles.richText" ref="translationContent" @click="handleContentClick")
            div(v-if="snapshot.loading" :class="bodyStyles.loading" role="status") {{ i18n.t('Loading') }}
            div(v-if="snapshot.error" :class="bodyStyles.error" role="alert") {{ i18n.t('Translate.Error') }}
      div(:class="bodyStyles.footerButtons")
        button.btn-primary(:class="bodyStyles.okButton" type="button" @click="close") {{ i18n.t('OK') }}
</template>
