<script setup>
import {computed, nextTick, onBeforeUnmount, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';

const props = defineProps({
  modelValue: {type: [String, Number], default: ''},
  options: {type: Array, required: true},
  id: {type: String, default: undefined},
  name: {type: String, default: undefined},
  placeholder: {type: String, default: ''},
  ariaLabel: {type: String, default: ''},
  selectTestId: {type: String, default: undefined},
  disabled: {type: Boolean, default: false},
  compact: {type: Boolean, default: false},
  fullWidth: {type: Boolean, default: false},
  ariaBusy: {type: [Boolean, String], default: undefined},
  beforeOpen: {type: Function, default: undefined},
  variant: {type: String, default: 'default'}
});

const emit = defineEmits(['update:modelValue', 'change', 'select']);

const el = ref(null);
const isOpen = ref(false);
const activeIndex = ref(-1);
const triggerEl = ref(null);
const menuEl = ref(null);
const menuStyle = ref({});

const chevronIcon = getIconContent('down');
const checkIcon = getIconContent('check');

const normalizedOptions = computed(() => (props.options || []).map((opt) => {
  if(opt && typeof opt === 'object') {
    return {
      value: opt.value,
      label: opt.label ?? String(opt.value ?? ''),
      subtitle: opt.subtitle,
      disabled: !!opt.disabled
    };
  }
  return {value: opt, label: String(opt ?? ''), subtitle: undefined, disabled: false};
}));

function valuesMatch(a, b) {
  return String(a ?? '') === String(b ?? '');
}

const selectedIndex = computed(() => normalizedOptions.value.findIndex((opt) => valuesMatch(opt.value, props.modelValue)));

const selectedOption = computed(() => {
  const idx = selectedIndex.value;
  return idx >= 0 ? normalizedOptions.value[idx] : undefined;
});

const displayLabel = computed(() => selectedOption.value?.label || props.placeholder || '');
const resolvedAriaLabel = computed(() => props.ariaLabel || props.placeholder || undefined);

function updatePosition() {
  const trigger = triggerEl.value;
  if(!trigger) return;
  const rect = trigger.getBoundingClientRect();
  const viewportWidth = window.innerWidth || 1280;
  const viewportHeight = window.innerHeight || 800;
  const minWidth = Math.max(rect.width, 168);
  const maxWidth = Math.min(Math.max(minWidth, 280), viewportWidth - 16);
  const menuHeight = menuEl.value?.offsetHeight || Math.min(normalizedOptions.value.length * 40 + 12, 280);
  const spaceBelow = viewportHeight - rect.bottom - 8;
  const spaceAbove = rect.top - 8;
  const openAbove = spaceBelow < menuHeight && spaceAbove > spaceBelow;
  const top = openAbove ?
    Math.max(8, rect.top - Math.min(menuHeight, spaceAbove) - 4) :
    Math.min(viewportHeight - 48, rect.bottom + 4);
  const left = Math.max(8, Math.min(rect.left, viewportWidth - minWidth - 8));
  menuStyle.value = {
    top: `${Math.round(top)}px`,
    left: `${Math.round(left)}px`,
    minWidth: `${Math.round(minWidth)}px`,
    maxWidth: `${Math.round(maxWidth)}px`,
    maxHeight: `${Math.max(120, Math.min(280, Math.round(openAbove ? spaceAbove - 8 : spaceBelow - 8)))}px`
  };
}

function close() {
  if(!isOpen.value) return;
  isOpen.value = false;
  activeIndex.value = -1;
  detachListeners();
}

function open() {
  if(props.disabled || !normalizedOptions.value.length) return;
  if(props.beforeOpen && props.beforeOpen() === false) return;
  isOpen.value = true;
  activeIndex.value = Math.max(0, selectedIndex.value);
  attachListeners();
  void nextTick(() => {
    updatePosition();
    const active = menuEl.value?.querySelector('.standard-select-option.is-selected');
    active?.scrollIntoView?.({block: 'nearest'});
  });
}

function toggle() {
  if(isOpen.value) close();
  else open();
}

function selectOption(option) {
  if(!option || option.disabled) return;
  emit('select', option.value);
  if(!valuesMatch(option.value, props.modelValue)) {
    emit('update:modelValue', option.value);
    emit('change', option.value);
  }
  close();
  triggerEl.value?.focus?.();
}

function moveActive(delta) {
  const list = normalizedOptions.value;
  if(!list.length) return;
  let next = activeIndex.value;
  for(let step = 0; step < list.length; step++) {
    next = (next + delta + list.length) % list.length;
    if(!list[next].disabled) {
      activeIndex.value = next;
      return;
    }
  }
}

function onTriggerKeydown(event) {
  if(props.disabled) return;
  if(event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    if(isOpen.value && activeIndex.value >= 0) {
      selectOption(normalizedOptions.value[activeIndex.value]);
    } else {
      open();
    }
  } else if(event.key === 'ArrowDown') {
    event.preventDefault();
    if(!isOpen.value) open();
    else moveActive(1);
  } else if(event.key === 'ArrowUp') {
    event.preventDefault();
    if(!isOpen.value) open();
    else moveActive(-1);
  } else if(event.key === 'Escape' && isOpen.value) {
    event.preventDefault();
    event.stopPropagation();
    close();
  }
}

function onOutsidePointerDown(event) {
  const target = event.target;
  if(triggerEl.value?.contains(target) || menuEl.value?.contains(target)) return;
  close();
}

function onWindowKeydown(event) {
  if(event.key === 'Escape' && isOpen.value) {
    event.preventDefault();
    event.stopPropagation();
    close();
    triggerEl.value?.focus?.();
  }
}

function onViewportChange() {
  if(isOpen.value) updatePosition();
}

function attachListeners() {
  document.addEventListener('pointerdown', onOutsidePointerDown, true);
  document.addEventListener('keydown', onWindowKeydown, true);
  window.addEventListener('resize', onViewportChange);
  window.addEventListener('scroll', onViewportChange, true);
}

function detachListeners() {
  document.removeEventListener('pointerdown', onOutsidePointerDown, true);
  document.removeEventListener('keydown', onWindowKeydown, true);
  window.removeEventListener('resize', onViewportChange);
  window.removeEventListener('scroll', onViewportChange, true);
}

watch(() => props.disabled, (disabled) => {
  if(disabled) close();
});

onBeforeUnmount(() => {
  detachListeners();
});

function focus() {
  triggerEl.value?.focus?.();
}

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus,
  open,
  close,
  triggerEl
});
</script>

<template lang="pug">
.standard-select(
  ref="el"
  :class="[`is-${variant}`, {'is-open': isOpen, 'is-disabled': disabled, 'is-compact': compact, 'is-full-width': fullWidth}]"
)
  button.standard-select-trigger(
    ref="triggerEl"
    type="button"
    role="combobox"
    aria-haspopup="listbox"
    :id="id"
    :name="name"
    :data-testid="selectTestId"
    :data-value="String(modelValue ?? '')"
    :aria-label="resolvedAriaLabel"
    :aria-expanded="isOpen ? 'true' : 'false'"
    :aria-busy="ariaBusy"
    :disabled="disabled"
    @click.stop="toggle"
    @keydown="onTriggerKeydown"
  )
    span.standard-select-value(:class="{'is-placeholder': !selectedOption}") {{ displayLabel }}
    span.standard-select-chevron.ds-inline-icon.tgico(aria-hidden="true") {{ chevronIcon }}
  Teleport(to="body")
    .standard-select-menu(
      v-if="isOpen"
      ref="menuEl"
      role="listbox"
      :aria-label="resolvedAriaLabel"
      :style="menuStyle"
    )
      button.standard-select-option(
        v-for="(option, index) in normalizedOptions"
        :key="String(option.value)"
        type="button"
        role="option"
        :data-value="String(option.value)"
        :disabled="option.disabled"
        :aria-selected="valuesMatch(option.value, modelValue) ? 'true' : 'false'"
        :class="{'is-selected': valuesMatch(option.value, modelValue), 'is-active': index === activeIndex}"
        @click.stop="selectOption(option)"
      )
        span.standard-select-option-copy
          span.standard-select-option-label {{ option.label }}
          span.standard-select-option-subtitle(v-if="option.subtitle") {{ option.subtitle }}
        span.standard-select-option-check.ds-inline-icon.tgico(
          v-if="valuesMatch(option.value, modelValue)"
          aria-hidden="true"
        ) {{ checkIcon }}
</template>

<style scoped>
.standard-select {
  display: inline-flex;
  position: relative;
  min-width: 0;
  max-width: 100%;
}

.standard-select.is-full-width {
  display: flex;
  width: 100%;
}

.standard-select-trigger {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2);
  width: 100%;
  min-width: 0;
  min-height: var(--ds-space-9);
  padding: var(--ds-space-1-5) var(--ds-space-3);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-md);
  background: var(--ds-surface-subtle);
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-normal);
  text-align: start;
  cursor: pointer;
  box-sizing: border-box;
  transition:
    border-color var(--ds-duration-fast) var(--ds-ease-standard),
    background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-select.is-inline .standard-select-trigger {
  border-color: transparent;
  background: transparent;
  color: var(--primary-color);
  min-height: var(--ds-space-8);
  padding-inline: var(--ds-space-2);
}

.standard-select.is-compact .standard-select-trigger {
  min-height: var(--ds-space-8);
  padding: var(--ds-space-1) var(--ds-space-2-5);
  font-size: var(--ds-text-base);
}

.standard-select-trigger:hover:not(:disabled),
.standard-select-trigger:focus-visible:not(:disabled) {
  border-color: var(--ds-border-accent-strong);
  background: var(--ds-surface-hover);
  outline: none;
}

.standard-select.is-open .standard-select-trigger {
  border-color: var(--primary-color);
  background: var(--ds-surface-elevated);
}

.standard-select.is-disabled .standard-select-trigger {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.standard-select-value {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.standard-select-value.is-placeholder {
  color: var(--secondary-text-color);
}

.standard-select-chevron {
  font-size: var(--ds-text-lg);
  color: var(--secondary-text-color);
  transition: transform var(--ds-duration-fast) var(--ds-ease-standard);
}

.standard-select.is-open .standard-select-chevron {
  transform: rotate(180deg);
  color: var(--primary-color);
}

.standard-select-menu {
  position: fixed;
  z-index: var(--ds-z-popover, 1100);
  display: flex;
  flex-direction: column;
  gap: var(--ds-space-0-5);
  padding: var(--ds-space-1-5);
  border: var(--ds-border-subtle-line);
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  color: var(--primary-text-color);
  box-shadow: var(--ds-shadow-lg, 0 var(--ds-space-3) var(--ds-space-8) var(--ds-black-32));
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
  box-sizing: border-box;
}

.standard-select-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ds-space-2-5);
  width: 100%;
  min-height: var(--ds-space-9);
  padding: var(--ds-space-1-5) var(--ds-space-3);
  border: 0;
  border-radius: var(--ds-radius-md);
  background: transparent;
  color: var(--primary-text-color);
  font-family: inherit;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-snug);
  text-align: start;
  cursor: pointer;
  box-sizing: border-box;
}

.standard-select-option:hover:not(:disabled),
.standard-select-option.is-active:not(:disabled) {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
}

.standard-select-option.is-selected {
  color: var(--primary-color);
  font-weight: var(--ds-weight-medium);
}

.standard-select-option:disabled {
  opacity: var(--ds-opacity-disabled);
  cursor: default;
}

.standard-select-option-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1 1 auto;
}

.standard-select-option-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.standard-select-option-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.standard-select-option-check {
  font-size: var(--ds-text-lg);
  color: var(--primary-color);
}
</style>
