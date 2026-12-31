<script setup>
import {computed, ref} from 'vue';

const props = defineProps({
  modelValue: {type: [Number, String], default: 0},
  min: {type: [Number, String], default: 0},
  max: {type: [Number, String], default: 100},
  step: {type: [Number, String], default: 1},
  disabled: {type: Boolean, default: false},
  inputId: {type: String, default: undefined},
  name: {type: String, default: undefined},
  inputTestId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined},
  ariaValueText: {type: String, default: undefined},
  inputClass: {type: [String, Array, Object], default: undefined}
});

const emit = defineEmits(['update:modelValue', 'input', 'change', 'pointerdown', 'pointerup', 'pointercancel']);

const el = ref(null);
const inputEl = ref(null);

const numericMin = computed(() => {
  const n = Number(props.min);
  return Number.isFinite(n) ? n : 0;
});

const numericMax = computed(() => {
  const n = Number(props.max);
  return Number.isFinite(n) ? n : 100;
});

const numericValue = computed(() => {
  const n = Number(props.modelValue);
  return Number.isFinite(n) ? n : numericMin.value;
});

const progressStyle = computed(() => {
  const span = numericMax.value - numericMin.value;
  if(span <= 0) {
    return {'--range-progress': '0%'};
  }
  const pct = Math.max(0, Math.min(100, ((numericValue.value - numericMin.value) / span) * 100));
  return {'--range-progress': `${pct}%`};
});

function parseValue(event) {
  const target = event?.target;
  if(target && typeof target.valueAsNumber === 'number' && Number.isFinite(target.valueAsNumber)) {
    return target.valueAsNumber;
  }
  const raw = target?.value ?? '';
  const num = Number(raw);
  return Number.isFinite(num) ? num : raw;
}

function onInput(event) {
  const next = parseValue(event);
  emit('update:modelValue', next);
  emit('input', next, event);
}

function onChange(event) {
  const next = parseValue(event);
  emit('update:modelValue', next);
  emit('change', next, event);
}

function focus() {
  inputEl.value?.focus?.();
}

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus,
  inputEl
});
</script>

<template lang="pug">
.standard-range(
  ref="el"
  :class="{'is-disabled': disabled}"
  :style="progressStyle"
)
  input.standard-range-input(
    ref="inputEl"
    type="range"
    :id="inputId"
    :name="name"
    :class="inputClass"
    :min="min"
    :max="max"
    :step="step"
    :value="modelValue"
    :disabled="disabled"
    :data-testid="inputTestId"
    :aria-label="ariaLabel"
    :aria-valuetext="ariaValueText"
    @input="onInput"
    @change="onChange"
    @pointerdown="emit('pointerdown', $event)"
    @pointerup="emit('pointerup', $event)"
    @pointercancel="emit('pointercancel', $event)"
  )
</template>

<style scoped>
.standard-range {
  display: flex;
  align-items: center;
  width: 100%;
  min-width: 0;
  height: var(--ds-space-7);
  box-sizing: border-box;
  touch-action: none;
}

.standard-range.is-disabled {
  opacity: var(--ds-opacity-disabled);
  pointer-events: none;
}

.standard-range-input {
  width: 100%;
  height: var(--ds-space-1-5);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-pill);
  outline: none;
  appearance: none;
  -webkit-appearance: none;
  touch-action: none;
  background: linear-gradient(
    to right,
    var(--ds-accent-telegram) 0%,
    var(--ds-accent-telegram) var(--range-progress, 0%),
    var(--ds-border-strong) var(--range-progress, 0%),
    var(--ds-border-strong) 100%
  );
  cursor: pointer;
}

.standard-range-input:disabled {
  cursor: default;
}

.standard-range-input::-webkit-slider-runnable-track {
  height: var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background: transparent;
}

.standard-range-input::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: var(--ds-space-4);
  height: var(--ds-space-4);
  margin-top: calc(var(--ds-space-1-5) * -1);
  border: var(--ds-border-width-medium) solid var(--ds-surface-elevated);
  border-radius: var(--ds-radius-round);
  background: var(--ds-accent-telegram);
  box-shadow: var(--ds-shadow-sm);
  cursor: pointer;
  transition:
    transform var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-range-input:hover:not(:disabled)::-webkit-slider-thumb,
.standard-range-input:active:not(:disabled)::-webkit-slider-thumb {
  transform: scale(1.12);
}

.standard-range-input:focus-visible::-webkit-slider-thumb {
  box-shadow: var(--ds-ring-accent);
}

.standard-range-input::-moz-range-track {
  height: var(--ds-space-1);
  border: 0;
  border-radius: var(--ds-radius-pill);
  background: var(--ds-border-strong);
}

.standard-range-input::-moz-range-progress {
  height: var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background: var(--ds-accent-telegram);
}

.standard-range-input::-moz-range-thumb {
  width: var(--ds-space-4);
  height: var(--ds-space-4);
  border: var(--ds-border-width-medium) solid var(--ds-surface-elevated);
  border-radius: var(--ds-radius-round);
  background: var(--ds-accent-telegram);
  box-shadow: var(--ds-shadow-sm);
  cursor: pointer;
  transition:
    transform var(--ds-duration-fast) var(--ds-ease-standard),
    box-shadow var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-range-input:hover:not(:disabled)::-moz-range-thumb,
.standard-range-input:active:not(:disabled)::-moz-range-thumb {
  transform: scale(1.12);
}

.standard-range-input:focus-visible::-moz-range-thumb {
  box-shadow: var(--ds-ring-accent);
}
</style>
