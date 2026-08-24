<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';
import SetTransition from '@components/singleTransition';
import {doubleRaf} from '@helpers/schedulers';
import type {ChatAudioModel, ChatAudioPlateState} from '@components/chat/audioModel';
import {createPlaybackSpeedMenu} from '@components/playbackSpeedMenu';

const props = defineProps<{model: ChatAudioModel}>();

const root = ref<HTMLDivElement>();
const content = ref<HTMLDivElement>();
const rateMenuHost = ref<HTMLDivElement>();
const state = ref<ChatAudioPlateState>(props.model.getState());
const rateMenuOpen = ref(false);
let rateMenu: ReturnType<typeof createPlaybackSpeedMenu> | undefined;
let unsubscribe: (() => void) | undefined;
let disposeRipple: (() => void) | undefined;
let disposed = false;
let visibilityVersion = 0;

const volumeIcons: Icon[] = ['volume_off', 'volume_mute', 'volume_down', 'volume_up'];

function getVolumeIcon() {
  const {volume, muted} = state.value;
  if(!volume || muted) {
    return volumeIcons[0];
  }
  if(volume > .5) {
    return volumeIcons[3];
  }
  if(volume > 0 && volume < .25) {
    return volumeIcons[1];
  }
  return volumeIcons[2];
}

function getProgressStyle() {
  return {width: `${Math.max(0, Math.min(1, state.value.progress)) * 100}%`};
}

function syncVisibility(visible: boolean) {
  if(!root.value) {
    return;
  }

  const version = ++visibilityVersion;
  SetTransition({
    element: root.value,
    duration: 250,
    className: 'is-visible',
    forwards: visible,
    onTransitionStart: () => {
      doubleRaf().then(() => {
        if(!disposed && version === visibilityVersion) {
          document.body.classList.toggle('is-pinned-audio-shown', visible);
        }
      });
    }
  });
}

function onVolumeInput(event: Event) {
  props.model.setVolume(Number((event.target as HTMLInputElement).value));
}

function onProgressInput(event: Event) {
  props.model.seek(Number((event.target as HTMLInputElement).value));
}

function selectRate(rate: number) {
  props.model.setPlaybackRate(rate);
}

function closeRateMenu() {
  rateMenuOpen.value = false;
}

function onDocumentPointerDown(event: PointerEvent) {
  if(rateMenuOpen.value && !root.value?.contains(event.target as Node)) {
    closeRateMenu();
  }
}

function onDocumentKeydown(event: KeyboardEvent) {
  if(event.key === 'Escape') {
    closeRateMenu();
  }
}

watch(() => state.value.visible, syncVisibility);
watch(rateMenuOpen, async(open) => {
  rateMenu?.element.classList.toggle('active', open);
  if(open) {
    await nextTick();
    rateMenu?.focus();
  }
});
watch(() => state.value.playbackRate, () => rateMenu?.update());

onMounted(() => {
  rateMenu = createPlaybackSpeedMenu({
    getValue: () => state.value.playbackRate,
    onChange: selectRate,
    onClose: closeRateMenu
  });
  rateMenu.element.dataset.testid = 'chat-audio-rate-menu';
  rateMenuHost.value?.append(rateMenu.element);
  rateMenu.update();
  unsubscribe = props.model.subscribe((nextState) => state.value = nextState);
  disposeRipple = content.value ? ripple(content.value).dispose : undefined;
  document.addEventListener('pointerdown', onDocumentPointerDown, true);
  document.addEventListener('keydown', onDocumentKeydown);
  syncVisibility(state.value.visible);
});

onBeforeUnmount(() => {
  disposed = true;
  ++visibilityVersion;
  unsubscribe?.();
  disposeRipple?.();
  document.removeEventListener('pointerdown', onDocumentPointerDown, true);
  document.removeEventListener('keydown', onDocumentKeydown);
  rateMenu?.dispose();
  rateMenu = undefined;
  document.body.classList.remove('is-pinned-audio-shown');
});
</script>

<template lang="pug">
div.pinned-container.pinned-audio(
  ref="root"
  data-testid="chat-audio-plate"
  :data-peer-id="state.source?.peerId"
  :data-mid="state.source?.mid"
  :data-saved-music-doc-id="state.source?.savedMusicDocId"
)
  .pinned-container-wrapper.pinned-audio-wrapper
    button.btn-icon.fast_rewind.active(
      type="button"
      data-testid="chat-audio-previous"
      aria-label="Previous audio"
      :disabled="state.previousDisabled"
      @click="props.model.previous"
    )
      span.tgico.button-icon {{ getIconContent('fast_rewind') }}
    button.btn-icon.active.pinned-audio-ico(
      type="button"
      data-testid="chat-audio-play"
      :class="[state.playIcon]"
      :aria-label="state.playIcon === 'pause' ? 'Pause audio' : 'Play audio'"
      @click="props.model.toggle"
    )
      span.tgico.button-icon {{ getIconContent(state.playIcon) }}
    button.btn-icon.fast_forward(
      type="button"
      data-testid="chat-audio-next"
      aria-label="Next audio"
      :class="{active: state.nextActive}"
      :disabled="state.nextDisabled"
      @click="props.model.next"
    )
      span.tgico.button-icon {{ getIconContent('fast_forward') }}
    .pinned-container-content.pinned-audio-content.hover-effect.rp(
      ref="content"
      data-testid="chat-audio-source"
      @click="props.model.openSource"
    )
      .pinned-container-title.pinned-audio-title(
        data-testid="chat-audio-title"
        v-html="state.titleHtml"
      )
      .pinned-container-subtitle.pinned-audio-subtitle(data-testid="chat-audio-subtitle")
        span.pinned-audio-time {{ state.timeText }}
        |  •
        span(v-html="state.subtitleHtml")
    .pinned-container-wrapper-utils.pinned-audio-wrapper-utils
      .btn-icon.player-volume.pinned-audio-volume.active(
        data-testid="chat-audio-volume"
        :aria-label="state.muted ? 'Unmute audio' : 'Mute audio'"
        @click="props.model.toggleMute"
      )
        span.tgico.button-icon.player-volume__icon {{ getIconContent(getVolumeIcon()) }}
        .progress-line-container
          .progress-line
            .progress-line__filled(:style="{width: `${Math.max(0, Math.min(1, state.volume / state.volumeMax)) * 100}%`}")
            input.progress-line__seek(
              data-testid="chat-audio-volume-range"
              type="range"
              min="0"
              :max="state.volumeMax"
              step="0.01"
              :value="state.volume"
              aria-label="Volume"
              @click.stop
              @input.stop="onVolumeInput"
            )
      .btn-icon.btn-menu-toggle.pinned-audio-rate(
        data-testid="chat-audio-rate"
        :class="{active: state.playbackRateActive, 'menu-open': rateMenuOpen}"
        aria-label="Playback speed"
        :aria-expanded="rateMenuOpen"
        @click.stop="rateMenuOpen = !rateMenuOpen"
      )
        span.tgico {{ getIconContent(state.playbackRate === 0.5 ? 'playback_05' : state.playbackRate === 1.5 ? 'playback_15' : state.playbackRate === 2 ? 'playback_2x' : 'playback_1x') }}
        .playback-speed-menu-host(
          ref="rateMenuHost"
          @click.stop
        )
      button.btn-icon(
        data-testid="chat-audio-repeat"
        :class="[state.repeatIcon, {active: state.repeatActive, hide: state.repeatHidden}]"
        aria-label="Repeat audio"
        :aria-pressed="state.repeatActive"
        @click="props.model.toggleRepeat"
      )
        span.tgico.button-icon {{ getIconContent(state.repeatIcon) }}
      button.btn-icon.close.pinned-container-close.pinned-audio-close(
        type="button"
        data-testid="chat-audio-close"
        aria-label="Close audio player"
        @click="props.model.stop"
      )
        span.tgico.button-icon {{ getIconContent('close') }}
  .pinned-audio-progress-wrapper
    .pinned-audio-progress.progress-line(data-testid="chat-audio-progress")
      .progress-line__filled(:style="getProgressStyle()")
      input.progress-line__seek(
        type="range"
        min="0"
        max="1"
        step="0.001"
        :value="state.progress"
        aria-label="Audio progress"
        @pointerdown="props.model.beginSeek"
        @pointerup="props.model.endSeek"
        @pointercancel="props.model.endSeek"
        @input="onProgressInput"
      )
</template>
