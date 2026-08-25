<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef, useTemplateRef} from 'vue';
import MediaEditorCanvasSurface from '@/vue/mediaEditor/MediaEditorCanvasSurface.vue';
import MediaEditorChrome from '@/vue/mediaEditor/MediaEditorChrome.vue';
import '@components/mediaEditor/mediaEditor.scss';

const props = defineProps({
  session: {type: Object, required: true}
});
const overlay = useTemplateRef('overlay');
const state = shallowRef(props.session.getState());
const canvasLabels = {
  ...props.session.labels.scene,
  canvas: props.session.labels.canvas,
  image: props.session.labels.image,
  paint: props.session.labels.paint,
  playback: props.session.labels.playback
};
const unsubscribe = props.session.subscribe(nextState => state.value = nextState);

onMounted(() => void props.session.start(overlay.value));
onBeforeUnmount(() => {
  unsubscribe();
  props.session.dispose();
});
</script>

<template lang="pug">
.media-editor__overlay.night(
  ref="overlay"
  aria-modal="true"
  role="dialog"
  tabindex="-1"
  :aria-busy="state.progress !== undefined ? 'true' : 'false'"
  :aria-label="session.labels.title"
)
  .media-editor__container
    MediaEditorCanvasSurface(
      :controller="session.canvasController"
      :labels="canvasLabels"
      :playback-controller="session.playbackController"
      :scene-controller="session.sceneController"
      :source="session.mediaSrc"
      :sticker-manager="session.stickerManager"
    )
    MediaEditorChrome(
      :controller="session.chromeController"
      :labels="session.labels"
      :sticker-manager="session.stickerManager"
      :tools-controller="session.toolController"
    )
    .media-editor__export-progress(v-if="state.progress !== undefined" role="status" aria-live="polite")
      progress(:value="state.progress" max="1")
      span {{ Math.round(state.progress * 100) }}%
    .media-editor__export-error(v-if="state.error" role="alert") {{ session.labels.error }}
</template>
