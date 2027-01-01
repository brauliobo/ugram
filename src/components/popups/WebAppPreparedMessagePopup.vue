<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import backend from '@backend';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Section from '@/vue/common/layout/Section.vue';
import Stack from '@/vue/common/layout/Stack.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const message = computed(() => props.popupProps.message || {});
const result = computed(() => message.value.result || {});
const preparedContent = computed(() => backend.model.keyboard.inlineResultDetails(result.value)?.sendMessage || {});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const previewText = computed(() => preparedContent.value.message || result.value.title || result.value.description || '');
const mediaType = computed(() => result.value.type || '');

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.prepared-message-popup(gap="sm" data-testid="web-app-prepared-message-popup-content")
  template(#header="")
    Stack.prepared-message-header(direction="row" align="center" gap="md")
      button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        Icon(name="close" size="lg")
      h2.prepared-message-title {{ t('BotSharePreparedMessageTitle') }}
  Stack.prepared-message-body(gap="lg")
    Section.prepared-message-preview(variant="card" gap="md")
      .prepared-message-badge {{ mediaType || 'Message' }}
      p.prepared-message-text(v-if="previewText") {{ previewText }}
      p.prepared-message-text.muted(v-else="") {{ t('BotSharePreparedMessageText', [props.popupProps.botId]) }}
    p.prepared-message-description {{ t('BotSharePreparedMessageText', [props.popupProps.botId]) }}
  template(#footer="")
    Stack.prepared-message-footer(direction="row" justify="end" gap="md" full-width)
      Button(variant="secondary" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
      Button(variant="primary" test-id="prepared-message-share" @click="props.popupProps.onShare()") {{ t('ShareFile') }}
</template>

<style scoped>
.prepared-message-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
}

.prepared-message-header {
  padding: var(--ds-space-4) var(--ds-space-5);
}

.prepared-message-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.prepared-message-body {
  padding: 0 var(--ds-space-5) var(--ds-space-5);
}

.prepared-message-preview {
  min-height: var(--ds-size-128);
  background: var(--surface-color, var(--ds-viewer-surface-panel));
}

.prepared-message-badge {
  display: inline-flex;
  align-self: flex-start;
  padding: var(--ds-space-1) var(--ds-space-2);
  border-radius: var(--ds-radius-md);
  background: var(--ds-violet-24);
  color: var(--ds-premium-lavender-light);
  font-size: var(--ds-text-base);
  text-transform: capitalize;
}

.prepared-message-text,
.prepared-message-description {
  margin: 0;
  line-height: var(--ds-leading-ratio-normal);
}

.prepared-message-text.muted,
.prepared-message-description {
  color: var(--secondary-text-color, var(--ds-white-68));
}

.prepared-message-footer {
  padding: 0 var(--ds-space-5) var(--ds-space-5);
}
</style>
