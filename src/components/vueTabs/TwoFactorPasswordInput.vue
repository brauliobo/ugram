<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type PasswordInputField from '@components/passwordInputField';
import type {LangPackKey} from '@lib/langPack';

const props = defineProps<{
  modelValue: string,
  name: string,
  label?: LangPackKey,
  labelText?: string,
  error?: boolean,
  disabled?: boolean,
  testId?: string
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>();

const host = ref<HTMLDivElement>();
let field: PasswordInputField | undefined;

function syncError() {
  if(!field) return;
  field.input.classList.toggle('error', !!props.error);
  field.input.toggleAttribute('disabled', !!props.disabled);
}

function syncLabel() {
  if(!field) return;
  field.options.label = props.label;
  field.options.labelText = props.labelText;
  field.setLabel();
}

function focus() {
  field?.input.focus();
}

function select() {
  field?.select();
}

defineExpose({focus, select});

onMounted(async() => {
  const {default: PasswordInputFieldClass} = await import('@components/passwordInputField');
  field = new PasswordInputFieldClass({
    name: props.name,
    label: props.label,
    labelText: props.labelText,
    onRawInput: (value) => emit('update:modelValue', value)
  }) as PasswordInputField;
  field.input.dataset.testid = props.testId || '';
  (field.input as HTMLInputElement).value = props.modelValue;
  host.value?.append(field.container);
  syncError();
});

watch(() => props.modelValue, (value) => {
  if(field && field.value !== value) field.value = value;
});
watch(() => [props.error, props.disabled], syncError);
watch(() => [props.label, props.labelText], syncLabel);

onBeforeUnmount(() => {
  if(field) {
    field.value = '';
    field.container.remove();
  }
  field = undefined;
});
</script>

<template lang="pug">
div(ref="host")
</template>
