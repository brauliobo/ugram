<script setup vapor>
import {onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import I18n from '@lib/langPack';

const props = defineProps({
  className: {type: String, default: undefined},
  controller: {type: Object, required: true}
});
const button = ref();
const languageVersion = ref(0);
const state = shallowRef(props.controller.getSnapshot());
let rippleHandle;
let unsubscribeController;
let unsubscribeLanguage;

const icons = {
  letters: getIconContent('ai_letters'),
  star1: getIconContent('ai_star1'),
  star2: getIconContent('ai_star2')
};

function getLabel() {
  languageVersion.value;
  return I18n.format('AiEditor.Title', true);
}

watch(button, (element) => {
  rippleHandle?.dispose();
  rippleHandle = element ? ripple(element, undefined, 'no') : undefined;
});

onMounted(() => {
  unsubscribeController = props.controller.subscribe((next) => state.value = next);
  unsubscribeLanguage = I18n.subscribe(() => languageVersion.value++);
});

onBeforeUnmount(() => {
  rippleHandle?.dispose();
  unsubscribeController?.();
  unsubscribeLanguage?.();
});
</script>

<template lang="pug">
button.chat-input-ai-editor-button.btn-icon(
  v-if="state.visible"
  ref="button"
  type="button"
  data-testid="input-field-message-ai-editor"
  :class="className"
  :aria-label="getLabel()"
  @click="controller.open"
)
  span.overlayed-icon.chat-input-ai-editor-button__icon(aria-hidden="true")
    span.tgico {{ icons.letters }}
    span.tgico.overlayed-icon__floating-icon.chat-input-ai-editor-button__star-1 {{ icons.star1 }}
    span.tgico.overlayed-icon__floating-icon.chat-input-ai-editor-button__star-2 {{ icons.star2 }}
</template>
