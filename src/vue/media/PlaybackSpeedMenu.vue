<script setup vapor>
import {nextTick, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import {
  formatPlaybackSpeed,
  normalizePlaybackSpeed,
  PLAYBACK_SPEED_MAX,
  PLAYBACK_SPEED_MIN,
  PLAYBACK_SPEED_STEP,
  PLAYBACK_SPEEDS
} from '@components/playbackSpeedPolicy';

const props = defineProps({
  value: {type: Number, required: true}
});
const emit = defineEmits(['change', 'close']);
const root = ref();
const slider = ref();

function getSliderProgress() {
  const current = normalizePlaybackSpeed(props.value);
  const ratio = (current - PLAYBACK_SPEED_MIN) / (PLAYBACK_SPEED_MAX - PLAYBACK_SPEED_MIN);
  return `${Math.max(0, Math.min(1, ratio)) * 100}%`;
}

function select(value) {
  emit('change', value);
  emit('close', true);
}

function onInput(event) {
  emit('change', normalizePlaybackSpeed(Number(event.target.value)));
}

function onKeydown(event) {
  if(event.key === 'Escape') {
    event.preventDefault();
    emit('close', true);
    return;
  }
  const buttons = [...root.value.querySelectorAll('.playback-speed-menu__option')];
  const current = event.target.closest?.('.playback-speed-menu__option');
  if(!current) {
    return;
  }
  let index = buttons.indexOf(current);
  if(event.key === 'ArrowDown' || event.key === 'ArrowRight') {
    index = (index + 1) % buttons.length;
  } else if(event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
    index = (index - 1 + buttons.length) % buttons.length;
  } else if(event.key === 'Home') {
    index = 0;
  } else if(event.key === 'End') {
    index = buttons.length - 1;
  } else {
    return;
  }
  event.preventDefault();
  buttons[index].focus();
}

async function focus() {
  await nextTick();
  slider.value?.focus();
}

function getElement() {
  return root.value;
}

watch(() => props.value, () => undefined);
defineExpose({focus, getElement});
</script>

<template lang="pug">
.btn-menu.playback-speed-menu(
  ref="root"
  role="menu"
  tabindex="-1"
  data-testid="playback-speed-menu"
  @keydown="onKeydown"
)
  .playback-speed-menu__slider-row
    span.playback-speed-menu__slider-value(data-testid="playback-speed-current") {{ formatPlaybackSpeed(props.value) }}
    input.playback-speed-menu__slider(
      ref="slider"
      type="range"
      :min="PLAYBACK_SPEED_MIN"
      :max="PLAYBACK_SPEED_MAX"
      :step="PLAYBACK_SPEED_STEP"
      :value="normalizePlaybackSpeed(props.value)"
      :style="{'--playback-speed-progress': getSliderProgress()}"
      aria-label="Playback speed"
      data-testid="playback-speed-slider"
      @input="onInput"
    )
  hr.playback-speed-menu__divider
  .playback-speed-menu__options(role="group")
    button.playback-speed-menu__option(
      v-for="speed in PLAYBACK_SPEEDS"
      :key="speed.value"
      type="button"
      role="menuitemradio"
      tabindex="-1"
      :class="{active: speed.value === normalizePlaybackSpeed(props.value)}"
      :aria-checked="speed.value === normalizePlaybackSpeed(props.value)"
      :data-testid="`playback-speed-option-${speed.value}`"
      @click="select(speed.value)"
    )
      span.playback-speed-menu__option-value {{ formatPlaybackSpeed(speed.value) }}
      span.playback-speed-menu__option-label {{ speed.label }}
      span.tgico.playback-speed-menu__check(:class="{hide: speed.value !== normalizePlaybackSpeed(props.value)}") {{ getIconContent('check') }}
</template>
