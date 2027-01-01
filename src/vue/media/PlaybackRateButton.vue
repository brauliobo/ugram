<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import cancelEvent from '@helpers/dom/cancelEvent';
import {getFullScreenElement} from '@helpers/dom/fullScreen';
import {getOverlayRoot} from '@helpers/appWindow';
import {positionFloatingMenu} from '@helpers/positionMenu';
import {formatPlaybackSpeed} from '@components/playbackSpeedPolicy';
import PlaybackSpeedMenu from '@/vue/media/PlaybackSpeedMenu.vue';
import appNavigationController from '@components/appNavigationController';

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
let listenerDoc;
let listenerWin;
let unregisterEscape;
const geometricFontMap = {
  '0': 'geometric_digit_0', '1': 'geometric_digit_1', '2': 'geometric_digit_2',
  '3': 'geometric_digit_3', '4': 'geometric_digit_4', '5': 'geometric_digit_5',
  '6': 'geometric_digit_6', '7': 'geometric_digit_7', '8': 'geometric_digit_8',
  '9': 'geometric_digit_9', 'x': 'geometric_letter_x', '.': 'geometric_dot'
};

function getOwnerDocument() {
  return button.value?.ownerDocument || document;
}

function detachMenuListeners() {
  unregisterEscape?.();
  unregisterEscape = undefined;
  if(listenerDoc) {
    listenerDoc.removeEventListener('pointerdown', onPointerDown, true);
    listenerDoc.removeEventListener('keydown', onKeydown, true);
    listenerDoc = undefined;
  }
  if(listenerWin) {
    listenerWin.removeEventListener('resize', reposition);
    listenerWin = undefined;
  }
}

function attachMenuListeners(ownerDoc) {
  detachMenuListeners();
  listenerDoc = ownerDoc;
  listenerWin = ownerDoc.defaultView;
  listenerDoc.addEventListener('pointerdown', onPointerDown, true);
  listenerDoc.addEventListener('keydown', onKeydown, true);
  listenerWin?.addEventListener('resize', reposition);
  if(typeof appNavigationController?.registerEscapeHandler === 'function') {
    unregisterEscape = appNavigationController.registerEscapeHandler(() => {
      if(!open.value) return true;
      close(true);
      return false;
    });
  }
}

function reposition() {
  const menuElement = menu.value?.getElement();
  if(!open.value || !button.value || !menuElement) return;
  positionFloatingMenu(button.value.getBoundingClientRect(), menuElement, 'top-end', [0, 8]);
}

function close(restoreFocus = false) {
  if(!open.value) return;
  open.value = false;
  detachMenuListeners();
  props.onMenuToggle?.(false);
  if(restoreFocus) nextTick(() => button.value?.focus());
}

async function toggle(event) {
  cancelEvent(event);
  if(open.value) {
    close();
    return;
  }
  const ownerDoc = getOwnerDocument();
  const fullScreen = ownerDoc === document ? getFullScreenElement() : ownerDoc.fullscreenElement;
  menuTarget.value = fullScreen?.contains(button.value) ?
    fullScreen :
    ownerDoc !== document ?
      ownerDoc.body :
      getOverlayRoot();
  open.value = true;
  attachMenuListeners(ownerDoc);
  props.onMenuToggle?.(true);
  await nextTick();
  const menuElement = menu.value?.getElement();
  if(!menuElement || !open.value) return;
  reposition();
  menu.value.focus();
}

function onPointerDown(event) {
  if(open.value &&
    !button.value?.contains(event.target) &&
    !menu.value?.getElement()?.contains(event.target)) close();
}

function onKeydown(event) {
  if(event.key === 'Escape' && open.value) {
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }
}

onMounted(() => {
  unsubscribe = props.model.subscribe((next) => value.value = next);
  props.controlsRef?.({
    setPlayBackRate: props.model.set,
    changeRateByAmount: props.model.change,
    isMenuOpen: () => open.value,
    close: () => close(false)
  });
});

onBeforeUnmount(() => {
  close();
  detachMenuListeners();
  unsubscribe?.();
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
    Icon.geometric-font-icon(
      v-for="(char, index) in formatPlaybackSpeed(value).split('')"
      :key="index"
      :name="geometricFontMap[char]"
      :class="`geometric-font-icon--${char === '.' ? 'dot' : char}`"
    )
  Teleport(:to="menuTarget")
    PlaybackSpeedMenu.active(
      v-if="open"
      ref="menu"
      :value="value"
      @change="props.model.set"
      @close="close"
    )
</template>
