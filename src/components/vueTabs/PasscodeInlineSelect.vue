<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {animateValue, simpleEasing} from '@helpers/animateValue';
import liteMode from '@helpers/liteMode';

const props = defineProps({
  isOpen: {type: Boolean, required: true},
  value: {type: Number, required: true},
  options: {type: Array, required: true},
  parent: {type: Object, required: false}
});
const emit = defineEmits(['close', 'change']);
const valueHost = ref();
const selectHost = ref();
let cancelClipAnimation;

const stopClipAnimation = () => {
  cancelClipAnimation?.();
  cancelClipAnimation = undefined;
  selectHost.value?.style.removeProperty('clip-path');
};

const onResize = () => {
  if(props.isOpen) emit('close');
};

function position() {
  if(!valueHost.value || !selectHost.value) return;
  stopClipAnimation();
  const valueRect = valueHost.value.getBoundingClientRect();
  const selectRect = selectHost.value.getBoundingClientRect();
  const option = selectHost.value.querySelector('.is-selected');
  if(!option) return;
  const optionRect = option.getBoundingClientRect();
  const optionTop = optionRect.top - selectRect.top;
  const optionBottom = optionTop + optionRect.height;
  let y = valueRect.top + valueRect.height / 2 - optionTop - optionRect.height / 2;
  const overflow = y + selectRect.height > window.innerHeight || y < 0;
  if(overflow) y += Math.max(0, -y) + Math.min(0, window.innerHeight - (y + selectRect.height));
  selectHost.value.style.setProperty('--x', String(valueRect.left + valueRect.width / 2));
  selectHost.value.style.setProperty('--y', String(y));
  if(!liteMode.isAvailable('animations')) return;
  selectHost.value.animate?.({opacity: [0, 1]}, {duration: 120});
  if(overflow) return;
  const maxDist = Math.max(optionTop, selectRect.height - optionBottom);
  cancelClipAnimation = animateValue(0, maxDist, 400, (distance) => {
    selectHost.value?.style.setProperty(
      'clip-path',
      `polygon(0% ${optionTop - distance}px, 100% ${optionTop - distance}px, 100% ${optionBottom + distance}px, 0px ${optionBottom + distance}px)`
    );
  }, {
    easing: simpleEasing,
    onEnd: () => {
      cancelClipAnimation = undefined;
      selectHost.value?.style.removeProperty('clip-path');
    }
  });
}

function isOutside(event) {
  const elements = [props.parent, selectHost.value].filter(Boolean);
  if(!elements.length) return false;
  return elements.every((element) => {
    const rect = element.getBoundingClientRect();
    return Math.max(rect.left - event.clientX, event.clientX - rect.right, rect.top - event.clientY, event.clientY - rect.bottom) > 100;
  });
}

function selectOption(optionValue, event) {
  event?.stopPropagation?.();
  emit('change', optionValue);
  emit('close');
}

watch(() => props.isOpen, (open) => {
  if(open) void nextTick(position);
  else stopClipAnimation();
});
onMounted(() => window.addEventListener('resize', onResize));
onBeforeUnmount(() => {
  stopClipAnimation();
  window.removeEventListener('resize', onResize);
});
</script>

<template lang="pug">
.passcode-inline-value(ref="valueHost") {{ options.find((option) => option.value === value)?.label }}
Teleport(to="body")
  .passcode-inline-overlay(v-if="isOpen" @click.stop="emit('close')" @mousemove="isOutside($event) && emit('close')")
    .passcode-inline-select-clip
      .passcode-inline-select(
        ref="selectHost"
        role="listbox"
        :aria-label="options.find((option) => option.value === value)?.label"
      )
        button.passcode-inline-option(
          v-for="option in options"
          :key="option.value"
          type="button"
          role="option"
          :aria-selected="option.value === value"
          :data-value="option.value"
          data-testid="passcode-auto-lock-option"
          :class="{'is-selected': option.value === value}"
          @click="selectOption(option.value, $event)"
        ) {{ option.label }}
</template>

<style scoped>
.passcode-inline-overlay {
  position: fixed;
  inset: 0;
  z-index: 5;
}

.passcode-inline-value {
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-heading);
  font-weight: var(--ds-weight-regular);
  color: var(--primary-color);
}

.passcode-inline-select-clip {
  position: absolute;
  left: calc(var(--x) * var(--ds-space-px));
  top: calc(var(--y) * var(--ds-space-px));
  transform: translateX(var(--ds-pct-neg-50));
  padding: var(--ds-space-8);
}

.passcode-inline-select {
  overflow: hidden;
  min-width: var(--ds-size-112);
  border-radius: var(--ds-radius-md);
  padding: var(--ds-space-1) 0;
  display: flex;
  flex-direction: column;
  background-color: var(--surface-color);
  box-shadow: var(--menu-box-shadow);
}

.passcode-inline-option {
  position: relative;
  height: var(--ds-space-10);
  overflow: hidden;
  border: 0;
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-regular);
  display: flex;
  align-items: center;
  justify-content: center;
  padding-inline: var(--ds-space-3);
  color: var(--primary-text-color);
  background: transparent;
  font-family: inherit;
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.passcode-inline-option.is-selected {
  color: var(--primary-color);
}

.passcode-inline-option:hover {
  background-color: var(--ds-hover-surface, var(--light-secondary-text-color));
}
</style>
