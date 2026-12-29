<script setup vapor>
import {nextTick, onBeforeUnmount, ref, watch} from 'vue';
import {getOverlayRoot} from '@helpers/appWindow';

const props = defineProps({
  busy: {type: Boolean, default: false},
  cancelLabel: {type: String, required: true},
  checkboxLabel: {type: String, required: false},
  confirmLabel: {type: String, required: true},
  description: {type: String, required: true},
  open: {type: Boolean, required: true},
  testId: {type: String, required: true},
  title: {type: String, required: true}
});
const emit = defineEmits(['close', 'confirm']);
const overlayRoot = getOverlayRoot();
const dialog = ref();
const checked = ref(false);
let previouslyFocused;

function close() {
  if(!props.busy) emit('close');
}

function confirm() {
  if(!props.busy) emit('confirm', checked.value);
}

function focusableElements() {
  return [...(dialog.value?.querySelectorAll('button:not(:disabled), input:not(:disabled)') || [])];
}

function handleKeydown(event) {
  if(event.key === 'Escape') {
    event.preventDefault();
    close();
    return;
  }
  if(event.key !== 'Tab') return;
  const focusable = focusableElements();
  if(!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if(event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if(!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

watch(() => props.open, async(open) => {
  if(open) {
    previouslyFocused = document.activeElement;
    checked.value = false;
    await nextTick();
    focusableElements()[0]?.focus();
  } else if(previouslyFocused?.isConnected) {
    previouslyFocused.focus();
    previouslyFocused = undefined;
  }
}, {immediate: true});

onBeforeUnmount(() => {
  if(previouslyFocused?.isConnected) previouslyFocused.focus();
});
</script>

<template lang="pug">
Teleport(v-if="open" :to="overlayRoot")
  .active-sessions-dialog-overlay(
    :data-testid="`${testId}-overlay`"
    @pointerdown.self="close"
  )
    .active-sessions-dialog(
      ref="dialog"
      role="dialog"
      aria-modal="true"
      :aria-busy="busy"
      :aria-labelledby="`${testId}-title`"
      :aria-describedby="`${testId}-description`"
      :data-testid="testId"
      @keydown="handleKeydown"
    )
      h3.active-sessions-dialog-title(:id="`${testId}-title`") {{ title }}
      p.active-sessions-dialog-description(:id="`${testId}-description`") {{ description }}
      label.active-sessions-dialog-checkbox(v-if="checkboxLabel")
        input(v-model="checked" type="checkbox" :disabled="busy")
        span {{ checkboxLabel }}
      .active-sessions-dialog-actions
        button.btn-primary.btn-transparent(
          type="button"
          :disabled="busy"
          :data-testid="`${testId}-cancel`"
          @click="close"
        ) {{ cancelLabel }}
        button.btn-primary.danger(
          type="button"
          :disabled="busy"
          :data-testid="`${testId}-confirm`"
          @click="confirm"
        ) {{ confirmLabel }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.active-sessions-dialog-overlay {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  padding: var(--ds-space-4);
  place-items: center;
  background: var(--ds-black-45);
}

.active-sessions-dialog {
  width: min(100%, var(--ds-size-384));
  padding: var(--ds-space-5);
  border-radius: var(--ds-radius-xl);
  color: var(--primary-text-color);
  background: var(--surface-color);
  box-shadow: 0 var(--ds-space-4) var(--ds-space-12) var(--ds-black-28);
}

.active-sessions-dialog-title {
  margin: 0 0 var(--ds-space-3);
  font-size: var(--ds-text-2xl);
}

.active-sessions-dialog-description {
  margin: 0;
  color: var(--secondary-text-color);
  line-height: 1.4;
}

.active-sessions-dialog-checkbox {
  display: flex;
  align-items: flex-start;
  gap: var(--ds-space-2-5);
  margin-block-start: var(--ds-space-4);
  cursor: pointer;
}

.active-sessions-dialog-checkbox input {
  flex: 0 0 auto;
  margin-block-start: var(--ds-space-1);
}

.active-sessions-dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--ds-space-2);
  margin-block-start: var(--ds-space-5);
}

@media (max-width: bp.$compact-max) {
  .active-sessions-dialog-overlay {
    align-items: end;
    padding: 0;
  }

  .active-sessions-dialog {
    width: 100%;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }
}
</style>
