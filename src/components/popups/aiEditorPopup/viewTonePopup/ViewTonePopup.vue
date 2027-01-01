<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import backend from '@backend';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CreatorLink from '@components/popups/aiEditorPopup/CreatorLink.vue';
import CustomEmoji from '@components/popups/aiEditorPopup/CustomEmoji.vue';
import RichTextHost from '@components/popups/aiEditorPopup/RichTextHost.vue';
import {confirmDeleteTone, showToneError} from '@components/popups/aiEditorPopup/controller';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';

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
const toneDetails = backend.model.message.composeToneDetails(tone);
const docId = ref(toneDetails.emojiId);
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
PopupLayout.ai-tone-popup-layout(gap="md" data-testid="view-tone-popup-layout")
  template(#header="")
    header.ai-tone-popup-header
      button.popup-close.btn-icon(type="button" :aria-label="t('Close')" :disabled="snapshot.loading" @click="controller.requestClose()")
        Icon(name="close" size="lg")
  main.ai-tone-popup-body
    Stack.ai-tone-emoji-header(v-if="docId" direction="row" align="center" justify="center")
      .ai-tone-view-emoji
        CustomEmoji(:controller="controller" :doc-id="docId" :size="64" @fail="docId = undefined")
    h2.view-tone-title(:id="titleId") {{ tone.title }}
    p.view-tone-description {{ t('AiEditor.ViewStyle.Description') }}

    Section.view-tone-comparison(variant="card" :padded="false" data-testid="view-tone-comparison")
      SectionHeader(variant="muted" :title="t('AiEditor.ViewStyle.Before')")
        template(#trailing="")
          Button(
            v-if="canRequestExample"
            variant="ghost"
            size="sm"
            icon="flip"
            test-id="view-tone-another-example"
            :disabled="snapshot.exampleStatus === 'loading'"
            @click="model.anotherExample()"
          ) {{ t('AiEditor.ViewStyle.AnotherExample') }}
      template(v-if="snapshot.exampleStatus === 'ready'")
        .view-tone-comparison-content
          RichTextHost(:controller="controller" :text="snapshot.example.from")
        SectionHeader(variant="muted" divider :title="t('AiEditor.ViewStyle.After')")
        .view-tone-comparison-content
          RichTextHost(:controller="controller" :text="snapshot.example.to")
      StateBlock(v-else-if="snapshot.exampleStatus === 'loading'" kind="loading" compact :message="t('Loading')")
      StateBlock(
        v-else=""
        kind="error"
        compact
        :message="t('AiEditor.ComposeError')"
        :action-label="t('Retry')"
        @action="model.retryExample()"
      )

    p.view-tone-note(v-if="!isCreator && toneDetails.authorPeerId")
      span {{ t('AiEditor.ViewStyle.CreatedBy') }}
      CreatorLink(:controller="controller" :peer-id="toneDetails.authorPeerId" @open="controller.hide()")
    p.view-tone-note(v-else-if="isCreator && toneDetails.installsCount") {{ t('AiEditor.ViewStyle.InstallsCountCreatedByYou', [toneDetails.installsCount.toString()]) }}
    p.view-tone-note(v-if="!hasFooterButton" data-testid="view-tone-limit") {{ t('AiEditor.ViewStyle.MaxSavedTones') }}
    StateBlock(
      v-if="snapshot.error"
      kind="error"
      compact
      :message="t(isCreator || popupProps.isSaved ? 'AiEditor.StyleRemoveError' : 'AiEditor.StyleAddError')"
    )
  template(#footer="")
    Button.view-tone-submit(
      v-if="hasFooterButton"
      :variant="isCreator || popupProps.isSaved ? 'danger-solid' : 'primary'"
      size="lg"
      full-width
      test-id="view-tone-submit"
      :disabled="snapshot.loading"
      :loading="snapshot.loading"
      @click="submit"
    ) {{ t(actionLangKey()) }}
</template>

<style scoped>
.ai-tone-popup-layout {
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-4xl);
}

.ai-tone-popup-header {
  display: flex;
  align-items: center;
}

.ai-tone-popup-body {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-3);
}

.ai-tone-emoji-header {
  padding-block: var(--ds-space-4) var(--ds-space-2);
}

.ai-tone-view-emoji {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-round);
  background-color: var(--surface-color);
}

.view-tone-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
  font-weight: var(--font-weight-bold);
  text-align: center;
}

.view-tone-description {
  margin: 0 auto;
  max-width: var(--ds-size-180);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  text-align: center;
}

.view-tone-comparison {
  border-radius: var(--ds-radius-3xl);
}

.view-tone-comparison-content {
  max-height: var(--ds-size-200);
  padding: 0 var(--ds-space-4) var(--ds-space-4);
  white-space: pre-wrap;
  word-wrap: break-word;
}

.view-tone-note {
  padding: 0 var(--ds-space-8);
  margin: 0 auto;
  text-align: center;
  font-size: var(--ds-text-md);
  color: var(--secondary-text-color);
}

.view-tone-submit {
  border-radius: var(--ds-radius-pill);
}
</style>
