<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef, watch} from 'vue';
import InputField from '@components/inputField';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';

const props = defineProps({
  autofocus: {type: Boolean, default: false},
  formatting: {type: Boolean, default: false},
  label: {type: String, required: true},
  maxLength: {type: Number, required: true},
  multiline: {type: Boolean, default: false},
  optionIndex: {type: Number, required: false},
  placeholderKey: {type: String, required: true},
  testId: {type: String, required: false},
  value: {type: String, required: true}
});
const emit = defineEmits(['change', 'keydown']);
const host = shallowRef();
const inputField = new InputField({
  canHaveFormatting: props.formatting ?
    ['bold', 'italic', 'link', 'underline', 'monospace', 'spoiler', 'strikethrough'] : undefined,
  canWrapCustomEmojis: true,
  maxLength: props.maxLength,
  placeholder: props.placeholderKey,
  withLinebreaks: props.multiline,
  onRawInput: () => {
    const {value, entities} = getRichValueWithCaret(inputField.input);
    emit('change', value, entities);
  }
});
inputField.input.setAttribute('aria-label', props.label);
if(props.testId) inputField.input.dataset.testid = props.testId;
if(props.optionIndex !== undefined) inputField.input.dataset.pollOption = props.optionIndex;
if(props.autofocus) inputField.input.setAttribute('autofocus', '');
inputField.input.addEventListener('keydown', forwardKeydown);

function forwardKeydown(event) {
  emit('keydown', event);
}

watch(() => props.value, (value) => {
  if(inputField.value !== value) inputField.setValueSilently(value);
});

onMounted(() => {
  inputField.setValueSilently(props.value);
  host.value.replaceChildren(inputField.input, inputField.placeholder);
});

onBeforeUnmount(() => inputField.input.removeEventListener('keydown', forwardKeydown));
</script>

<template lang="pug">
.poll-rich-input(ref="host" :data-markup-tooltip-host="formatting || undefined")
</template>

<style scoped lang="scss">
.poll-rich-input {
  position: relative;
  min-height: var(--ds-space-11);
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border: var(--ds-border-width-hairline) solid var(--input-border-color, var(--border-color));
  border-radius: var(--ds-radius-md-lg);
  color: var(--primary-text-color);
  background: var(--surface-color, var(--background-color));

  :deep(.input-field-input) {
    min-height: var(--ds-space-5-5);
    outline: 0;
    white-space: pre-wrap;
  }

  :deep(.input-field-input.error) {
    color: var(--danger-color);
  }

  :deep(.input-field-placeholder) {
    inset-inline-start: var(--ds-space-3);
    top: var(--ds-space-2-5);
    pointer-events: none;
  }
}
</style>
