<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {getOverlayRoot} from '@helpers/appWindow';

const props = defineProps({
  open: {type: Boolean, required: true},
  position: {type: Object, required: true},
  terminateLabel: {type: String, required: true}
});
const emit = defineEmits(['close', 'terminate']);
const overlayRoot = getOverlayRoot();
const menu = ref();
const coordinates = ref({left: 0, top: 0});
let previouslyFocused;

function restoreFocus() {
  if(previouslyFocused?.isConnected) previouslyFocused.focus();
  previouslyFocused = undefined;
}

async function positionAndFocus() {
  coordinates.value = {left: props.position.x, top: props.position.y};
  await nextTick();
  if(!menu.value) return;
  const rect = menu.value.getBoundingClientRect();
  coordinates.value = {
    left: Math.max(8, Math.min(props.position.x, window.innerWidth - rect.width - 8)),
    top: Math.max(8, Math.min(props.position.y, window.innerHeight - rect.height - 8))
  };
  menu.value.querySelector('[role="menuitem"]')?.focus();
}

function onDocumentPointerDown(event) {
  if(props.open && !menu.value?.contains(event.target)) emit('close');
}

function onDocumentKeydown(event) {
  if(!props.open || event.key !== 'Escape') return;
  event.preventDefault();
  emit('close');
}

watch(() => props.open, (open) => {
  if(open) {
    previouslyFocused = document.activeElement;
    void positionAndFocus();
  } else {
    restoreFocus();
  }
}, {immediate: true});
watch(() => [props.position.x, props.position.y], () => {
  if(props.open) void positionAndFocus();
});
onMounted(() => {
  document.addEventListener('pointerdown', onDocumentPointerDown);
  document.addEventListener('keydown', onDocumentKeydown);
});
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown);
  document.removeEventListener('keydown', onDocumentKeydown);
  restoreFocus();
});
</script>

<template lang="pug">
Teleport(v-if="open" :to="overlayRoot")
  #active-sessions-contextmenu.active-sessions-context-menu(
    ref="menu"
    role="menu"
    data-testid="active-sessions-context-menu"
    :style="{left: `${coordinates.left}px`, top: `${coordinates.top}px`}"
    @contextmenu.prevent
  )
    button.active-sessions-context-menu-item(
      type="button"
      role="menuitem"
      data-testid="active-sessions-context-terminate"
      @click="emit('terminate')"
    )
      span.tgico(aria-hidden="true") {{ getIconContent('stop') }}
      span {{ terminateLabel }}
</template>

<style scoped>
.active-sessions-context-menu {
  position: fixed;
  z-index: 1001;
  min-width: var(--ds-size-160);
  padding: var(--ds-space-1-5);
  border: var(--ds-border);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  box-shadow: 0 var(--ds-space-2) var(--ds-space-6) var(--ds-black-20);
}

.active-sessions-context-menu-item {
  display: flex;
  width: 100%;
  min-height: var(--ds-space-10);
  align-items: center;
  gap: var(--ds-space-3);
  padding: var(--ds-space-2) var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-md);
  color: var(--danger-color);
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.active-sessions-context-menu-item:hover,
.active-sessions-context-menu-item:focus-visible {
  background: rgba(var(--danger-color-rgb, 229, 57, 53), .1);
}
</style>
