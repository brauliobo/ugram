<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CreatorLink from '@components/popups/aiEditorPopup/CreatorLink.vue';
import CustomEmoji from '@components/popups/aiEditorPopup/CustomEmoji.vue';
import RichTextHost from '@components/popups/aiEditorPopup/RichTextHost.vue';
import {confirmDeleteTone, showToneError} from '@components/popups/aiEditorPopup/controller';
import styles from '@components/popups/aiEditorPopup/viewTonePopup/styles.module.scss';
import shellStyles from '@/scss/modulePartials/tonePopupShell.module.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const model = props.popupProps.model;
const tone = props.popupProps.tone;
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef(model.getSnapshot());
const docId = ref(tone.emoji_id);
let unsubscribe;
const titleId = computed(() => `${props.controller.getSnapshot().testId}-title`);

const isCreator = computed(() => model.isCreator());
const hasFooterButton = computed(() => model.canSave());
const canRequestExample = computed(() => snapshot.value.exampleNumber < props.popupProps.limits.examples);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function actionLangKey() {
  if(props.popupProps.isSaved) return 'AiEditor.ViewStyle.RemoveStyle';
  if(isCreator.value) return 'AiEditor.ViewStyle.DeleteStyle';
  return 'AiEditor.ViewStyle.SaveStyle';
}

async function submit() {
  if(isCreator.value) {
    try {
      await confirmDeleteTone();
    } catch(_) {
      return;
    }
  }
  const success = await model.submit();
  if(!success) {
    showToneError(isCreator.value || props.popupProps.isSaved ?
      'AiEditor.StyleRemoveError' : 'AiEditor.StyleAddError');
    return;
  }
  showToneError(isCreator.value || props.popupProps.isSaved ?
    'AiEditor.StyleRemoved' : 'AiEditor.StyleAdded');
  props.controller.hide();
}

onMounted(() => {
  unsubscribe = model.subscribe((value) => {
    snapshot.value = value;
    props.controller.setLoading(value.loading);
  });
  i18n.subscribe(() => languageVersion.value++, lifecycle);
});

onBeforeUnmount(() => {
  unsubscribe?.();
  lifecycle.dispose();
  model.dispose();
});
</script>

<template lang="pug">
.ai-tone-popup-layout(:class="shellStyles.popupContainer" data-testid="view-tone-popup-layout")
  header.ai-tone-popup-header(:class="shellStyles.popupHeader")
    button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.loading" @click="controller.requestClose()")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
  main.ai-tone-popup-body(:class="styles.popupBody")
    .ai-tone-emoji-header(v-if="docId" :class="styles.header")
      .ai-tone-view-emoji(:class="styles.emojiButton")
        CustomEmoji(:controller="controller" :doc-id="docId" :size="64" @fail="docId = undefined")
    h2(:id="titleId" :class="styles.title") {{ tone.title }}
    p(:class="styles.description") {{ t('AiEditor.ViewStyle.Description') }}

    section(:class="styles.comparison" data-testid="view-tone-comparison")
      header(:class="styles.comparisonHeader")
        span {{ t('AiEditor.ViewStyle.Before') }}
        button(
          v-if="canRequestExample"
          type="button"
          :class="styles.anotherExampleButton"
          data-testid="view-tone-another-example"
          :disabled="snapshot.exampleStatus === 'loading'"
          @click="model.anotherExample()"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('flip') }}
          span {{ t('AiEditor.ViewStyle.AnotherExample') }}
      template(v-if="snapshot.exampleStatus === 'ready'")
        RichTextHost(:controller="controller" :text="snapshot.example.from")
        .ai-tone-comparison-divider(:class="styles.comparisonDivider")
        header(:class="styles.comparisonHeader") {{ t('AiEditor.ViewStyle.After') }}
        RichTextHost(:controller="controller" :text="snapshot.example.to")
      .ai-editor-loading(v-else-if="snapshot.exampleStatus === 'loading'" role="status") {{ t('Loading') }}
      .ai-editor-error(v-else="" role="alert")
        span {{ t('AiEditor.ComposeError') }}
        button.ai-editor-retry(type="button" @click="model.retryExample()") {{ t('Retry') }}

    p(v-if="!isCreator && tone.author_id" :class="styles.note")
      span {{ t('AiEditor.ViewStyle.CreatedBy') }}
      CreatorLink(:controller="controller" :peer-id="tone.author_id.toPeerId()" @open="controller.hide()")
    p(v-else-if="isCreator && tone.installs_count" :class="styles.note") {{ t('AiEditor.ViewStyle.InstallsCountCreatedByYou', [tone.installs_count.toString()]) }}
    p(v-if="!hasFooterButton" :class="styles.note" data-testid="view-tone-limit") {{ t('AiEditor.ViewStyle.MaxSavedTones') }}
    p.ai-tone-error(v-if="snapshot.error" role="alert") {{ t(isCreator || popupProps.isSaved ? 'AiEditor.StyleRemoveError' : 'AiEditor.StyleAddError') }}
  footer.ai-tone-popup-footer(v-if="hasFooterButton" :class="shellStyles.popupFooter")
    button.btn(
      type="button"
      data-testid="view-tone-submit"
      :class="isCreator || popupProps.isSaved ? 'danger' : 'primary'"
      :disabled="snapshot.loading"
      @click="submit"
    ) {{ t(actionLangKey()) }}
</template>
