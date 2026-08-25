<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import {getLangText} from '@lib/mediaPlayer/qualityText';

const props = defineProps({
  model: {type: Object, required: true},
  skin: {type: String, required: true},
  onMenuToggle: Function,
  controlsRef: Function
});
const root = ref();
const state = ref(props.model.getState());
const open = ref(false);
let unsubscribe;

function close() {
  if(!open.value) return;
  open.value = false;
  props.onMenuToggle?.(false);
}

function toggle() {
  open.value = !open.value;
  props.onMenuToggle?.(open.value);
}

function select(option) {
  props.model.select(option);
  close();
}

function onPointerDown(event) {
  if(open.value && !root.value?.contains(event.target)) close();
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
    type="button"
    :class="[`${props.skin}__button`, {'menu-open': open, 'quality-levels-switch-button--is-hd': state.selectedHeight === 1080}]"
    aria-label="Video quality"
    :aria-expanded="open"
    data-testid="video-quality"
    @click="toggle"
  )
    span.tgico {{ getIconContent(state.selectedHeight === 1080 ? 'settings_clipped_corner' : 'settings') }}
    svg.quality-levels-switch-button__hd-icon(width="14" height="10" viewBox="0 0 14 10")
      rect(width="14" height="10" rx="2" fill="currentColor")
      path(fill="black" d="M2 2h1.5v2h1.5V2h1.5v6H5V5.5H3.5V8H2zm5.5 0H10a2.5 2.5 0 0 1 0 5H7.5zm1.5 1.5v3h1a1 1 0 0 0 0-3z")
  .btn-menu.active.quality-levels-menu(v-if="open" role="menu" data-testid="quality-menu")
    button.btn-menu-item(
      v-for="option in state.options"
      :key="option.id"
      type="button"
      role="menuitemradio"
      :aria-checked="option.id === (state.selectedHeight || 'auto')"
      :data-testid="`quality-${option.id}`"
      @click="select(option)"
    )
      span.tgico.btn-menu-item-icon {{ option.id === (state.selectedHeight || 'auto') ? getIconContent('check') : '' }}
      span(v-if="option.id === 'auto'") {{ getLangText('Hls.ResolutionHeightAuto') }}
      span.btn-menu-item-with-auxiliary-text(v-else)
        | {{ getLangText(`Hls.ResolutionHeightName${option.id}`) }}
        span.btn-menu-item-auxiliary-text {{ option.id }}p
</template>
