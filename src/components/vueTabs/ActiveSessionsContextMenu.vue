<script setup>
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import {getOverlayRoot} from '@helpers/appWindow';
import ActionMenu from '@/vue/common/buttons/ActionMenu.vue';

const props = defineProps({
  open: {type: Boolean, required: true},
  position: {type: Object, required: true},
  terminateLabel: {type: String, required: true}
});
const emit = defineEmits(['close', 'terminate']);
const overlayRoot = getOverlayRoot();
const menuAnchor = ref();
const coordinates = ref({left: 0, top: 0});
let previouslyFocused;

const menuItems = computed(() => [{
  key: 'terminate',
  label: props.terminateLabel,
  icon: 'stop',
  danger: true,
  testId: 'active-sessions-context-terminate'
}]);

function restoreFocus() {
  if(previouslyFocused?.isConnected) previouslyFocused.focus();
  previouslyFocused = undefined;
}

async function positionAndFocus() {
  coordinates.value = {left: props.position.x, top: props.position.y};
  await nextTick();
  if(!menuAnchor.value) return;
  const rect = menuAnchor.value.getBoundingClientRect();
  coordinates.value = {
    left: Math.max(8, Math.min(props.position.x, window.innerWidth - rect.width - 8)),
    top: Math.max(8, Math.min(props.position.y, window.innerHeight - rect.height - 8))
  };
  menuAnchor.value.querySelector('[role="menuitem"]')?.focus();
}

watch(() => props.open, (open) => {
  if(open) {
    previouslyFocused = document.activeElement;
    void positionAndFocus();
  } else {
    restoreFocus();
  }
}, {immediate: true});
watch([() => props.position.x, () => props.position.y], () => {
  if(props.open) void positionAndFocus();
});
onBeforeUnmount(() => {
  restoreFocus();
});
</script>

<template lang="pug">
Teleport(v-if="open" :to="overlayRoot")
  .active-sessions-context-anchor(
    ref="menuAnchor"
    :style="{left: `${coordinates.left}px`, top: `${coordinates.top}px`}"
    @contextmenu.prevent
  )
    ActionMenu#active-sessions-contextmenu.active-sessions-context-menu(
      :open="open"
      role="menu"
      :items="menuItems"
      test-id="active-sessions-context-menu"
      @select="emit('terminate')"
      @close="emit('close')"
    )
</template>

<style scoped>
.active-sessions-context-anchor {
  position: fixed;
  z-index: var(--ds-z-popover, 1100);
}

.active-sessions-context-menu {
  position: static;
  inset: auto;
}
</style>
