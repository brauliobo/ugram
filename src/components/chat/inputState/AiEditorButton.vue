<script setup>
import {onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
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
    Icon(name="ai_letters")
    Icon.overlayed-icon__floating-icon.chat-input-ai-editor-button__star-1(name="ai_star1")
    Icon.overlayed-icon__floating-icon.chat-input-ai-editor-button__star-2(name="ai_star2")
</template>
