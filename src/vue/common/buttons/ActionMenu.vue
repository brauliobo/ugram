<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import appNavigationController from '@components/appNavigationController';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  open: {type: Boolean, default: false},
  items: {type: Array, default: () => []},
  align: {type: String, default: 'end'},
  position: {type: String, default: 'bottom'},
  testId: {type: String, default: undefined}
});

const emit = defineEmits(['select', 'close']);

const menuEl = ref(null);
let unregisterEscape;

function syncEscapeHandler(isOpen) {
  unregisterEscape?.();
  unregisterEscape = undefined;
  if(isOpen && typeof appNavigationController?.registerEscapeHandler === 'function') {
    unregisterEscape = appNavigationController.registerEscapeHandler(() => {
      if(!props.open) return true;
      emit('close');
      return false;
    });
  }
}

function onOutsidePointerDown(event) {
  if(!props.open) return;
  if(menuEl.value?.contains(event.target)) return;
  emit('close');
}

function onKeydown(event) {
  if(props.open && event.key === 'Escape' && !event.defaultPrevented) {
    event.preventDefault();
    event.stopPropagation();
    emit('close');
  }
}

function onSelect(item) {
  if(item.disabled) return;
  emit('select', item);
  emit('close');
}

watch(() => props.open, syncEscapeHandler, {immediate: true});

onMounted(() => {
  document.addEventListener('pointerdown', onOutsidePointerDown, true);
  document.addEventListener('keydown', onKeydown, true);
});

onBeforeUnmount(() => {
  unregisterEscape?.();
  unregisterEscape = undefined;
  document.removeEventListener('pointerdown', onOutsidePointerDown, true);
  document.removeEventListener('keydown', onKeydown, true);
});

defineExpose({
  el: menuEl,
  get $el() {
    return menuEl.value;
  },
  menuEl
});
</script>

<template lang="pug">
.ds-action-menu(
  v-if="open"
  ref="menuEl"
  role="menu"
  :data-testid="testId"
  :class="[`ds-action-menu--${align}`, `ds-action-menu--${position}`]"
)
  button.ds-action-menu__item(
    v-for="item in items"
    :key="item.key || item.action || item.label"
    type="button"
    role="menuitem"
    :disabled="item.disabled"
    :data-testid="item.testId"
    :class="{'is-danger': item.danger, 'is-active': item.active}"
    @click.stop="onSelect(item)"
  )
    Icon(v-if="item.icon" :name="item.icon" size="md" :danger="item.danger")
    span.ds-action-menu__label {{ item.label }}
</template>

<style scoped>
.ds-action-menu {
  position: absolute;
  z-index: var(--ds-z-popover, 1100);
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  min-width: var(--ds-size-160);
  padding: var(--ds-space-1-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  box-shadow: var(--ds-shadow-lg, 0 var(--ds-space-2) var(--ds-space-6) var(--ds-black-30));
  box-sizing: border-box;
}

.ds-action-menu--end {
  inset-inline-end: var(--ds-space-2);
}

.ds-action-menu--start {
  inset-inline-start: var(--ds-space-2);
}

.ds-action-menu--bottom {
  top: calc(100% + var(--ds-space-1));
}

.ds-action-menu--top {
  bottom: calc(100% + var(--ds-space-1));
}

.ds-action-menu__item {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2-5);
  width: 100%;
  min-height: var(--ds-space-9);
  padding: var(--ds-space-2) var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
  text-align: start;
  cursor: pointer;
  white-space: nowrap;
  box-sizing: border-box;
}

.ds-action-menu__item:hover:not(:disabled),
.ds-action-menu__item:focus-visible:not(:disabled) {
  background: var(--ds-hover-surface);
  outline: none;
}

.ds-action-menu__item.is-danger {
  color: var(--danger-color);
}

.ds-action-menu__item.is-active {
  color: var(--primary-color);
  font-weight: var(--ds-weight-medium);
}

.ds-action-menu__item:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.ds-action-menu__label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
