<script setup lang="ts">
import {computed} from 'vue';
import styles from '@components/codeInputField.module.scss';

const props = defineProps<{
  modelValue: string,
  length: number,
  error?: boolean,
  disabled?: boolean,
  testId?: string
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string],
  fill: [value: string]
}>();

const digits = computed(() => Array.from({length: props.length}, (_, index) => props.modelValue[index] || ''));

function onInput(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const value = input.value.replace(/\D/g, '').slice(0, props.length);
  input.value = value;
  emit('update:modelValue', value);
  if(value.length === props.length) emit('fill', value);
}
</script>

<template lang="pug">
div(:class="[styles.wrap, props.error && styles.error, props.disabled && styles.disabled]" :data-testid="props.testId")
  input(:class="styles.input" type="text" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" :value="props.modelValue" :disabled="props.disabled" @input="onInput")
  div(v-for="(digit, index) in digits" :key="index" :class="styles.digit")
    .digit-content(v-if="digit" :class="styles.digitContent") {{ digit }}
</template>
