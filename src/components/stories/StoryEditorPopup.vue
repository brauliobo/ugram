<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {STORY_PRIVACY_OPTIONS} from '@components/stories/storyPrivacy';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import Radio from '@/vue/common/inputs/Radio.vue';
import Textarea from '@/vue/common/inputs/Textarea.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const caption = ref(props.popupProps.caption || '');
const privacyType = ref(props.popupProps.privacyType || 'everyone');
const saving = ref(false);
const error = ref('');
const canSave = computed(() => !saving.value && caption.value.length <= 2048);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

async function save() {
  if(!canSave.value)
    return;
  saving.value = true;
  error.value = '';
  try {
    const result = await props.popupProps.onSave?.({caption: caption.value, privacyType: privacyType.value});
    if(result !== false)
      props.controller.hide();
  }
  catch(nextError) {
    error.value = nextError?.message || t('Error.AnError');
  }
  finally {
    saving.value = false;
  }
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div.story-editor-popup(data-testid="story-editor-popup")
  header.story-editor-header
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      Icon(name="close")
    h2 {{ t('Story') }}
  form.story-editor-form(@submit.prevent="save")
    label.story-editor-field
      span.story-editor-label {{ t('DescriptionPlaceholder') }}
      Textarea(
        v-model="caption"
        :maxlength="2048"
        :rows="5"
        input-test-id="story-editor-caption"
        :aria-label="t('DescriptionPlaceholder')"
        variant="plain"
      )
      span.story-editor-counter {{ caption.length }} / 2048
    fieldset.story-editor-privacy
      legend.story-editor-label {{ t('PrivacyTitle') }}
      Radio.story-editor-option(
        v-for="option in STORY_PRIVACY_OPTIONS"
        :key="option.value"
        name="story-privacy"
        :value="option.value"
        v-model="privacyType"
        :label="t(option.label)"
      )
    StateBlock(v-if="error" kind="error" compact :message="error")
    footer.story-editor-footer
      Button(variant="secondary" :disabled="saving" @click="props.controller.requestClose()") {{ t('Cancel') }}
      Button(type="submit" variant="primary" :disabled="!canSave" test-id="story-editor-save") {{ t(saving ? 'Loading' : 'Save') }}
</template>

<style scoped>
:global(.vue-popup-dialog.popup-story-editor) { z-index: var(--ds-z-drawer); }
.story-editor-popup { display: grid; gap: var(--ds-space-4); width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8))); max-width: 100%; box-sizing: border-box; padding: var(--ds-space-5); color: var(--primary-text-color); }
.story-editor-header { display: flex; align-items: center; gap: var(--ds-space-3); }
.story-editor-header h2 { flex: 1; margin: 0; font-size: var(--ds-text-2xl); text-align: center; }
.story-editor-form { display: grid; gap: var(--ds-space-4); }
.story-editor-field { display: grid; gap: var(--ds-space-1-5); }
.story-editor-label { font-size: var(--ds-text-lg); font-weight: var(--ds-weight-medium); }
.story-editor-counter { color: var(--secondary-text-color); font-size: var(--ds-text-xs); text-align: end; }
.story-editor-privacy { display: grid; gap: var(--ds-space-2); border: 0; margin: 0; padding: 0; }
.story-editor-option { display: flex; align-items: center; gap: var(--ds-space-2-5); min-height: var(--ds-space-9); cursor: pointer; }
.story-editor-footer { display: flex; justify-content: flex-end; gap: var(--ds-space-2-5); }
</style>
