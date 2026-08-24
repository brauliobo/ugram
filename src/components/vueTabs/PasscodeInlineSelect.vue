<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {animateValue, simpleEasing} from '@helpers/animateValue';
import {getIconContent} from '@components/icon';
import styles from '@components/sidebarLeft/tabs/passcodeLock/inlineSelect.module.scss';

type Option = {value: number, label: string};
const props = defineProps<{
  isOpen: boolean,
  value: number,
  options: Option[],
  parent?: HTMLElement
}>();
const emit = defineEmits<{close: [], change: [value: number]}>();
const valueHost = ref<HTMLDivElement>();
const selectHost = ref<HTMLDivElement>();
const onResize = () => {
  if(props.isOpen) emit('close');
};

function position() {
  if(!valueHost.value || !selectHost.value) return;
  const valueRect = valueHost.value.getBoundingClientRect();
  const selectRect = selectHost.value.getBoundingClientRect();
  const option = selectHost.value.querySelector<HTMLElement>('.' + styles.selected);
  if(!option) return;
  const optionRect = option.getBoundingClientRect();
  const optionTop = optionRect.top - selectRect.top;
  const optionBottom = optionTop + optionRect.height;
  let y = valueRect.top + valueRect.height / 2 - optionTop - optionRect.height / 2;
  const overflow = y + selectRect.height > window.innerHeight || y < 0;
  if(overflow) y += Math.max(0, -y) + Math.min(0, window.innerHeight - (y + selectRect.height));
  selectHost.value.style.setProperty('--x', String(valueRect.left + valueRect.width / 2));
  selectHost.value.style.setProperty('--y', String(y));
  selectHost.value.animate({opacity: [0, 1]}, {duration: 120});
  if(overflow) return;
  const maxDist = Math.max(optionTop, selectRect.height - optionBottom);
  animateValue(0, maxDist, 400, (distance) => {
    selectHost.value?.style.setProperty('clip-path', `polygon(0% ${optionTop - distance}px, 100% ${optionTop - distance}px, 100% ${optionBottom + distance}px, 0px ${optionBottom + distance}px)`);
  }, {easing: simpleEasing, onEnd: () => selectHost.value?.style.removeProperty('clip-path')});
}

function isOutside(event: MouseEvent) {
  const elements = [props.parent, selectHost.value].filter(Boolean) as HTMLElement[];
  if(!elements.length) return false;
  return elements.every((element) => {
    const rect = element.getBoundingClientRect();
    return Math.max(rect.left - event.clientX, event.clientX - rect.right, rect.top - event.clientY, event.clientY - rect.bottom) > 100;
  });
}

watch(() => props.isOpen, (open) => {
  if(open) void nextTick(position);
});
onMounted(() => window.addEventListener('resize', onResize));
onBeforeUnmount(() => window.removeEventListener('resize', onResize));
</script>

<template lang="pug">
div(:class="styles.Value" ref="valueHost") {{ options.find((option) => option.value === value)?.label }}
Teleport(to="body")
  .overlay(v-if="isOpen" :class="styles.Overlay" @click.stop="emit('close')" @mousemove="isOutside($event) && emit('close')")
    .select-clip(:class="styles.SelectClip")
      .select(:class="styles.Select" ref="selectHost")
        .option(
          v-for="option in options"
          :key="option.value"
          :class="[styles.Option, option.value === value && styles.selected]"
          @click.stop="emit('change', option.value); emit('close')"
        ) {{ option.label }}
</template>
