<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getFullScreenElement} from '@helpers/dom/fullScreen';
import {getOverlayRoot} from '@helpers/appWindow';
import {positionMenuTrigger} from '@helpers/positionMenu';
import {formatPlaybackSpeed} from '@components/playbackSpeedPolicy';
import PlaybackSpeedMenu from '@/vue/media/PlaybackSpeedMenu.vue';

const props = defineProps({
  skin: {type: String, required: true},
  model: {type: Object, required: true},
  onMenuToggle: Function,
  controlsRef: Function
});
const button = ref();
const menu = ref();
const value = ref(props.model.getValue());
const open = ref(false);
const menuTarget = ref(document.body);
let unsubscribe;
const geometricFontMap = {
  '0': 'geometric_digit_0', '1': 'geometric_digit_1', '2': 'geometric_digit_2',
  '3': 'geometric_digit_3', '4': 'geometric_digit_4', '5': 'geometric_digit_5',
  '6': 'geometric_digit_6', '7': 'geometric_digit_7', '8': 'geometric_digit_8',
  '9': 'geometric_digit_9', 'x': 'geometric_letter_x', '.': 'geometric_dot'
};

function close(restoreFocus = false) {
  if(!open.value) return;
  open.value = false;
  props.onMenuToggle?.(false);
  if(restoreFocus) nextTick(() => button.value?.focus());
}

async function toggle(event) {
  cancelEvent(event);
  if(open.value) {
    close();
    return;
  }
  const fullScreen = getFullScreenElement();
  menuTarget.value = fullScreen?.contains(button.value) ? fullScreen : getOverlayRoot();
  open.value = true;
  props.onMenuToggle?.(true);
  await nextTick();
  const menuElement = menu.value?.getElement();
  if(!menuElement) return;
  positionMenuTrigger(button.value, menuElement, 'top-right', {top: 8, bottom: 8});
  menu.value.focus();
}

function onPointerDown(event) {
  if(open.value &&
    !button.value?.contains(event.target) &&
    !menu.value?.getElement()?.contains(event.target)) close();
}

function onKeydown(event) {
  if(event.key === 'Escape' && open.value) close(true);
}

onMounted(() => {
  unsubscribe = props.model.subscribe((next) => value.value = next);
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeydown);
  props.controlsRef?.({
    setPlayBackRate: props.model.set,
    changeRateByAmount: props.model.change,
    isMenuOpen: () => open.value
  });
});

onBeforeUnmount(() => {
  close();
  unsubscribe?.();
  document.removeEventListener('pointerdown', onPointerDown, true);
  document.removeEventListener('keydown', onKeydown);
});
</script>

<template lang="pug">
button.btn-icon.btn-menu-toggle.playback-rate-button-menu(
  ref="button"
  type="button"
  :class="[`mediaspeed_empty`, `${props.skin}__button`, {'menu-open': open}]"
  aria-label="Playback speed"
  aria-haspopup="menu"
  :aria-expanded="open"
  data-testid="video-playback-rate"
  @click="toggle"
)
  span.playback-speed-icon-floating
    span.tgico.geometric-font-icon(
      v-for="(char, index) in formatPlaybackSpeed(value).split('')"
      :key="index"
      :class="`geometric-font-icon--${char === '.' ? 'dot' : char}`"
    ) {{ getIconContent(geometricFontMap[char]) }}
  Teleport(:to="menuTarget")
    PlaybackSpeedMenu.active(
      v-if="open"
      ref="menu"
      :value="value"
      @change="props.model.set"
      @close="close"
    )
</template>
