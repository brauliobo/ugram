<script setup vapor>
import {nextTick, onBeforeUnmount, ref, watch} from 'vue';
import appNavigationController from '@components/appNavigationController';
import {getIconContent} from '@components/icon';
import {getOverlayRoot} from '@helpers/appWindow';
import overlayCounter from '@helpers/overlayCounter';

const props = defineProps({
  closeLabel: {type: String, required: true},
  currentId: {type: String, default: ''},
  defaultLabel: {type: String, required: true},
  devices: {type: Array, required: true},
  emptyLabel: {type: String, required: true},
  error: {type: String, default: ''},
  loading: {type: Boolean, default: false},
  loadingLabel: {type: String, required: true},
  open: {type: Boolean, required: true},
  retryLabel: {type: String, required: true},
  rtl: {type: Boolean, default: false},
  title: {type: String, required: true}
});
const emit = defineEmits(['close', 'retry', 'select']);
const dialog = ref();
const overlayRoot = getOverlayRoot();
let navigationItem;
let restoreFocus;

function close() {
  emit('close');
}

function select(deviceId) {
  emit('select', deviceId);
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

function removeNavigationItem() {
  if(!navigationItem) return;
  appNavigationController.removeItem(navigationItem);
  navigationItem = undefined;
}

watch(() => props.open, async(open, wasOpen) => {
  if(open) {
    restoreFocus = document.activeElement;
    overlayCounter.isOverlayActive = true;
    navigationItem = {
      type: 'popup',
      onPop: () => {
        navigationItem = undefined;
        close();
      }
    };
    appNavigationController.pushItem(navigationItem);
    await nextTick();
    const selected = dialog.value?.querySelector('input:checked');
    (selected || focusableElements()[0])?.focus();
    return;
  }
  if(wasOpen) {
    overlayCounter.isOverlayActive = false;
    removeNavigationItem();
    if(restoreFocus?.isConnected) restoreFocus.focus();
    restoreFocus = undefined;
  }
}, {immediate: true});

onBeforeUnmount(() => {
  if(props.open) overlayCounter.isOverlayActive = false;
  removeNavigationItem();
  if(restoreFocus?.isConnected) restoreFocus.focus();
});
</script>

<template lang="pug">
Teleport(v-if="open" :to="overlayRoot")
  .speakers-camera-picker-overlay(
    data-testid="speakers-camera-picker-overlay"
    :dir="rtl ? 'rtl' : 'ltr'"
    @pointerdown.self="close"
  )
    .speakers-camera-picker(
      ref="dialog"
      role="dialog"
      aria-modal="true"
      :aria-busy="loading"
      aria-labelledby="speakers-camera-picker-title"
      data-testid="speakers-camera-picker"
      @keydown="handleKeydown"
    )
      header.speakers-camera-picker-header
        button.speakers-camera-picker-close(
          type="button"
          :aria-label="closeLabel"
          data-testid="speakers-camera-picker-close"
          @click="close"
        )
          span.tgico(aria-hidden="true") {{ getIconContent('close') }}
        h2#speakers-camera-picker-title {{ title }}
      .speakers-camera-picker-body
        .speakers-camera-picker-status(v-if="loading" role="status") {{ loadingLabel }}
        .speakers-camera-picker-status.speakers-camera-picker-error(v-else-if="error" role="alert")
          span {{ error }}
          button.btn-primary.btn-transparent(type="button" @click="emit('retry')") {{ retryLabel }}
        form.speakers-camera-picker-list(v-else="")
          label.speakers-camera-picker-option(data-testid="speakers-camera-picker-default")
            input(
              type="radio"
              name="speakers-camera-device"
              value=""
              :checked="!currentId"
              @change="select('')"
            )
            span.speakers-camera-picker-radio(aria-hidden="true")
            span {{ defaultLabel }}
          label.speakers-camera-picker-option(
            v-for="device in devices"
            :key="device.deviceId"
            :data-testid="`speakers-camera-picker-device-${device.deviceId}`"
          )
            input(
              type="radio"
              name="speakers-camera-device"
              :value="device.deviceId"
              :checked="device.deviceId === currentId"
              @change="select(device.deviceId)"
            )
            span.speakers-camera-picker-radio(aria-hidden="true")
            span {{ device.label || device.deviceId }}
          p.speakers-camera-picker-empty(v-if="!devices.length") {{ emptyLabel }}
</template>

<style scoped lang="scss">
.speakers-camera-picker-overlay {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  padding: var(--ds-space-4);
  place-items: center;
  background: rgba(0, 0, 0, .45);
}

.speakers-camera-picker {
  display: flex;
  width: min(26rem, calc(100vw - 2rem));
  max-height: min(38rem, calc(100vh - 2rem));
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
  color: var(--primary-text-color);
  box-shadow: 0 1rem 3rem rgba(0, 0, 0, .28);
}

.speakers-camera-picker-header {
  display: grid;
  min-height: 4rem;
  align-items: center;
  grid-template-columns: 3rem 1fr 3rem;
  padding-inline: var(--ds-space-2);
}

.speakers-camera-picker-header h2 {
  margin: 0;
  font-size: var(--ds-text-xl-lg);
  font-weight: 600;
  grid-column: 2;
  text-align: center;
}

.speakers-camera-picker-close {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: inherit;
  cursor: pointer;
  place-items: center;
}

.speakers-camera-picker-close:hover,
.speakers-camera-picker-close:focus-visible {
  background: var(--light-filled-secondary-text-color);
}

.speakers-camera-picker-body {
  overflow: auto;
  padding: 0 var(--ds-space-3) var(--ds-space-3);
}

.speakers-camera-picker-list {
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-1);
}

.speakers-camera-picker-option {
  display: grid;
  min-height: 3.5rem;
  align-items: center;
  gap: var(--ds-space-3-5);
  grid-template-columns: 1.25rem 1fr;
  padding: var(--ds-space-2-5) var(--ds-space-3);
  border-radius: var(--ds-radius-lg);
  cursor: pointer;
  line-height: 1.35;
}

.speakers-camera-picker-option:hover,
.speakers-camera-picker-option:focus-within {
  background: var(--light-filled-secondary-text-color);
}

.speakers-camera-picker-option input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.speakers-camera-picker-radio {
  width: 1.25rem;
  height: 1.25rem;
  border: 2px solid var(--secondary-text-color);
  border-radius: 50%;
  box-shadow: inset 0 0 0 .25rem var(--surface-color);
}

.speakers-camera-picker-option input:checked + .speakers-camera-picker-radio {
  border-color: var(--primary-color);
  background: var(--primary-color);
}

.speakers-camera-picker-option input:focus-visible + .speakers-camera-picker-radio {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.speakers-camera-picker-status,
.speakers-camera-picker-empty {
  margin: 0;
  padding: var(--ds-space-5);
  color: var(--secondary-text-color);
  text-align: center;
}

.speakers-camera-picker-error {
  display: grid;
  gap: var(--ds-space-3);
}

@media (max-width: 480px) {
  .speakers-camera-picker-overlay {
    align-items: end;
    padding: 0;
  }

  .speakers-camera-picker {
    width: 100%;
    max-height: min(75vh, 38rem);
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }
}
</style>
