<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import {getLangText} from '@lib/mediaPlayer/qualityText';

const props = defineProps({
  model: {type: Object, required: true},
  skin: {type: String, required: true},
  onMenuToggle: Function,
  controlsRef: Function
});
const root = ref();
const button = ref();
const menu = ref();
const state = shallowRef(props.model.getState());
const open = ref(false);
let unsubscribe;

function close() {
  if(!open.value) return;
  open.value = false;
  props.onMenuToggle?.(false);
}

async function toggle() {
  open.value = !open.value;
  props.onMenuToggle?.(open.value);
  if(open.value) {
    await nextTick();
    menu.value?.querySelector('[aria-checked="true"]')?.focus();
  }
}

function select(option) {
  props.model.select(option);
  close();
}

function getOptionLabel(option) {
  return option.id === 'auto' ?
    getLangText('Hls.ResolutionHeightAuto') :
    getLangText('Hls.ResolutionHeightName' + option.id);
}

function onPointerDown(event) {
  if(open.value && !root.value?.contains(event.target)) close();
}

function onKeydown(event) {
  if(event.key === 'Escape') {
    event.preventDefault();
    close();
    nextTick(() => button.value?.focus());
    return;
  }
  const menuElement = menu.value;
  if(!menuElement) return;
  const options = [...menuElement.querySelectorAll('[role="menuitemradio"]')];
  const current = event.target.closest?.('[role="menuitemradio"]');
  if(!current) return;
  let index = options.indexOf(current);
  if(event.key === 'ArrowDown' || event.key === 'ArrowRight') {
    index = (index + 1) % options.length;
  } else if(event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
    index = (index - 1 + options.length) % options.length;
  } else if(event.key === 'Home') {
    index = 0;
  } else if(event.key === 'End') {
    index = options.length - 1;
  } else {
    return;
  }
  event.preventDefault();
  options[index].focus();
}

onMounted(() => {
  unsubscribe = props.model.subscribe((next) => state.value = next);
  document.addEventListener('pointerdown', onPointerDown, true);
  props.controlsRef?.({loadQualityLevels: props.model.load, isMenuOpen: () => open.value});
});
onBeforeUnmount(() => {
  close();
  unsubscribe?.();
  document.removeEventListener('pointerdown', onPointerDown, true);
});
</script>

<template lang="pug">
.quality-levels-switch-button-wrap(ref="root" v-show="state.options.length")
  button.btn-icon.btn-menu-toggle.checkable-button-menu.quality-levels-switch-button(
    ref="button"
    type="button"
    :class="[`${props.skin}__button`, {'menu-open': open, 'quality-levels-switch-button--is-hd': state.selectedHeight === 1080}]"
    aria-label="Video quality"
    aria-haspopup="menu"
    :aria-expanded="open"
    data-testid="video-quality"
    @click="toggle"
  )
    Icon(:name="state.selectedHeight === 1080 ? 'settings_clipped_corner' : 'settings'")
    svg.quality-levels-switch-button__hd-icon(width="14" height="10" viewBox="0 0 14 10")
      rect(width="14" height="10" rx="2" fill="currentColor")
      path(fill="black" d="M2 2h1.5v2h1.5V2h1.5v6H5V5.5H3.5V8H2zm5.5 0H10a2.5 2.5 0 0 1 0 5H7.5zm1.5 1.5v3h1a1 1 0 0 0 0-3z")
  .btn-menu.active.quality-levels-menu(
    v-if="open"
    ref="menu"
    role="menu"
    data-testid="quality-menu"
    @keydown="onKeydown"
  )
    button.btn-menu-item(
      v-for="option in state.options"
      :key="option.id"
      type="button"
      role="menuitemradio"
      tabindex="-1"
      :aria-checked="option.id === (state.selectedHeight || 'auto')"
      :data-testid="`quality-${option.id}`"
      @click="select(option)"
      @keydown.enter.stop.prevent="select(option)"
      @keydown.space.stop.prevent="select(option)"
    )
      Icon.btn-menu-item-icon(v-if="option.id === (state.selectedHeight || 'auto')" name="check")
      span.btn-menu-item-icon(v-else aria-hidden="true")
      span.btn-menu-item-with-auxiliary-text
        span(v-text="getOptionLabel(option)")
        span.btn-menu-item-auxiliary-text(v-if="option.id !== 'auto'" v-text="option.id + 'p'")
</template>
