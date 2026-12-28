<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import wrapEmojiText from '@lib/richTextProcessor/wrapEmojiText';
import {InputFieldEmoji} from '@components/inputFieldEmoji';

const MAX_FOLDER_NAME_LENGTH = 12;

const props = defineProps({
  initialValue: {type: Object, default: undefined},
  onInput: {type: Function, default: undefined}
});

const containerRef = ref(null);
let inputField;
let removeInputListener;

function getInputField() {
  return inputField;
}

function setValue(value) {
  if(!inputField) {
    return;
  }
  inputField.value = value ? wrapEmojiText(value.text, true, value.entities) : '';
}

onMounted(() => {
  inputField = new InputFieldEmoji({
    label: 'FilterNameHint',
    maxLength: MAX_FOLDER_NAME_LENGTH
  });
  setValue(props.initialValue);
  const handleInput = () => {
    props.onInput?.(inputField.value);
  };
  inputField.input.addEventListener('input', handleInput);
  removeInputListener = () => {
    inputField.input.removeEventListener('input', handleInput);
  };
  containerRef.value?.replaceChildren(inputField.container);
});

onBeforeUnmount(() => {
  removeInputListener?.();
  removeInputListener = undefined;
  inputField?.cleanup();
  inputField = undefined;
  containerRef.value?.replaceChildren();
});

defineExpose({
  getInputField,
  setValue
});
</script>

<template lang="pug">
.edit-folder-input-host(ref="containerRef")
</template>
