<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import {STORY_PRIVACY_OPTIONS} from '@components/stories/storyPrivacy';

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
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    h2 {{ t('Story') }}
  form.story-editor-form(@submit.prevent="save")
    label.story-editor-field
      span.story-editor-label {{ t('DescriptionPlaceholder') }}
      textarea.story-editor-caption(
        v-model="caption"
        maxlength="2048"
        rows="5"
        data-testid="story-editor-caption"
        :aria-label="t('DescriptionPlaceholder')"
      )
      span.story-editor-counter {{ caption.length }} / 2048
    fieldset.story-editor-privacy
      legend.story-editor-label {{ t('PrivacyTitle') }}
      label.story-editor-option(v-for="option in STORY_PRIVACY_OPTIONS" :key="option.value")
        input(type="radio" name="story-privacy" :value="option.value" v-model="privacyType")
        span {{ t(option.label) }}
    p.story-editor-error(v-if="error" role="alert") {{ error }}
    footer.story-editor-footer
      button.btn-secondary(type="button" :disabled="saving" @click="props.controller.requestClose()") {{ t('Cancel') }}
      button.btn-primary(type="submit" :disabled="!canSave" data-testid="story-editor-save") {{ t(saving ? 'Loading' : 'Save') }}
</template>

<style scoped>
.story-editor-popup { display:grid; gap: var(--ds-space-4); width:min(var(--ds-size-480), calc(100vw - var(--ds-space-8))); max-width: 100%; box-sizing: border-box; padding: var(--ds-space-5); color:var(--primary-text-color); }
.story-editor-header { display:flex; align-items:center; gap: var(--ds-space-3); }
.story-editor-header h2 { flex:1; margin: 0; font-size: var(--ds-text-2xl); text-align:center; }
.story-editor-form { display:grid; gap: var(--ds-space-4); }
.story-editor-field { display:grid; gap: var(--ds-space-1-5); }
.story-editor-label { font-size: var(--ds-text-lg); font-weight:500; }
.story-editor-caption { width:100%; resize:vertical; border:var(--ds-border); border-radius: var(--ds-radius-md-lg); padding: var(--ds-space-3); color:inherit; background:var(--background-color); font:inherit; }
.story-editor-counter { color:var(--secondary-text-color); font-size: var(--ds-text-xs); text-align:end; }
.story-editor-privacy { display:grid; gap: var(--ds-space-2); border:0; margin: 0; padding: 0; }
.story-editor-option { display:flex; align-items:center; gap: var(--ds-space-2-5); min-height:var(--ds-space-9); cursor:pointer; }
.story-editor-error { margin: 0; color:var(--danger-color); }
.story-editor-footer { display:flex; justify-content:flex-end; gap: var(--ds-space-2-5); }
</style>
