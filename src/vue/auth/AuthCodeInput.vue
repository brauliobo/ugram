<script setup vapor>
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import codeStyles from '@components/codeInputField.module.scss';

const props = defineProps({
  length: {type: Number, required: true},
  disabled: {type: Boolean, default: false},
  error: {type: Boolean, default: false},
  label: {type: String, required: true},
  testId: {type: String, required: true},
  className: {type: String, default: ''}
});
const emit = defineEmits(['change', 'fill', 'focus', 'blur']);
const input = ref();
const value = ref('');
const focused = ref(false);
const inserting = ref(false);
const activeStart = ref(-1);
const activeEnd = ref(-1);
const previousSelection = {
  inserting: false,
  start: null,
  end: null
};
const shiftDown = ref(false);

const digits = computed(() => Array.from({length: props.length}));

function syncSelection({start, end, originalStart, originalEnd, isInserting}) {
  previousSelection.inserting = isInserting;
  previousSelection.start = originalStart;
  previousSelection.end = originalEnd;
  activeStart.value = start ?? -1;
  activeEnd.value = end ?? -1;
}

function updateSelection(inputType) {
  const element = input.value;
  if(!element || !focused.value || element.ownerDocument.activeElement !== element ||
    element.selectionStart === null || element.selectionEnd === null) {
    syncSelection({
      start: null,
      end: null,
      originalStart: element?.selectionStart ?? null,
      originalEnd: element?.selectionEnd ?? null,
      isInserting: false
    });
    inserting.value = false;
    return;
  }

  const isInserting = element.value.length < props.length && element.selectionStart === element.value.length;
  inserting.value = isInserting;
  if(isInserting || element.selectionStart !== element.selectionEnd) {
    syncSelection({
      start: element.selectionStart,
      end: isInserting ? element.selectionEnd + 1 : element.selectionEnd,
      originalStart: element.selectionStart,
      originalEnd: element.selectionEnd,
      isInserting
    });
    return;
  }

  let start;
  let end;
  let direction;
  if(element.selectionStart === 0) {
    start = 0;
    end = 1;
    direction = 'forward';
  } else if(element.selectionStart === props.length) {
    start = props.length - 1;
    end = props.length;
    direction = 'backward';
  } else {
    let startOffset = 0;
    let endOffset = 1;
    if(previousSelection.start !== null && previousSelection.end !== null) {
      const navigatedBackwards = element.selectionStart < previousSelection.end &&
        Math.abs(previousSelection.start - previousSelection.end) === 1;
      direction = navigatedBackwards ? 'backward' : 'forward';
      if((navigatedBackwards && !previousSelection.inserting && inputType !== 'deleteContentForward') ||
        (!navigatedBackwards && shiftDown.value)) {
        --startOffset;
      }
    }
    if(shiftDown.value && inputType === undefined) ++endOffset;
    start = element.selectionStart + startOffset;
    end = element.selectionEnd + startOffset + endOffset;
  }
  element.setSelectionRange(start, end, direction);
  syncSelection({
    start,
    end,
    originalStart: element.selectionStart,
    originalEnd: element.selectionEnd,
    isInserting
  });
}

function onInput(event) {
  const element = event.currentTarget;
  const oldValue = value.value;
  const selectionSize = Math.abs((previousSelection.start ?? 0) - (previousSelection.end ?? 0));
  let nextValue = element.value;
  if(previousSelection.inserting || selectionSize === oldValue.length) {
    nextValue = nextValue.replace(/[^\d]/g, '');
  }
  nextValue = nextValue.slice(0, props.length);
  const invalid = !/^\d*$/.test(nextValue);
  if((element.value.length && !nextValue.length) || nextValue === oldValue || invalid) {
    element.value = oldValue;
    if(invalid) {
      element.setSelectionRange(previousSelection.start ?? 0, previousSelection.end ?? 0);
    }
    return;
  }
  if(nextValue.length < oldValue.length) updateSelection(event.inputType);
  value.value = nextValue;
  element.value = nextValue;
  emit('change', nextValue);
  if(nextValue.length === props.length) emit('fill', nextValue);
}

function onFocus() {
  const element = input.value;
  element.setSelectionRange(value.value.length, value.value.length);
  focused.value = true;
  updateSelection();
  emit('focus');
}

function onBlur() {
  focused.value = false;
  shiftDown.value = false;
  updateSelection();
  emit('blur');
}

function onKeyDown(event) {
  if(event.key === 'Shift') shiftDown.value = true;
}

function onKeyUp(event) {
  if(event.key === 'Shift') shiftDown.value = false;
}

function clear(notify = false) {
  value.value = '';
  if(input.value) input.value.value = '';
  if(notify) emit('change', '');
}

function focus() {
  input.value?.focus();
}

watch(() => props.length, () => {
  clear();
  void nextTick(() => updateSelection());
});

function onSelectionChange() {
  updateSelection();
}

document.addEventListener('selectionchange', onSelectionChange);
onBeforeUnmount(() => document.removeEventListener('selectionchange', onSelectionChange));

defineExpose({clear, focus, input, value});
</script>

<template lang="pug">
div(:class="[codeStyles.wrap, error && codeStyles.error, disabled && codeStyles.disabled, className]" :aria-invalid="error")
  input(
    ref="input"
    :class="codeStyles.input"
    :data-testid="testId"
    :aria-label="label"
    :aria-invalid="error"
    inputmode="numeric"
    autocomplete="one-time-code"
    pattern="^\\d*$"
    required
    spellcheck="false"
    dir="ltr"
    :disabled="disabled"
    @focus="onFocus"
    @blur="onBlur"
    @keydown="onKeyDown"
    @keyup="onKeyUp"
    @input="onInput"
  )
  div(
    v-for="(_, index) in digits"
    :key="index"
    :class="[codeStyles.digit, activeStart <= index && index < activeEnd && codeStyles.active]"
    aria-hidden="true"
  )
    Transition(name="s")
      div(v-if="value[index]" :class="codeStyles.digitContent") {{ value[index] }}
    div(v-if="inserting && value.length === index" :class="codeStyles.caret")
</template>
