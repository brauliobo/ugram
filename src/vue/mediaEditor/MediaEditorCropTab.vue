<script setup vapor>
import {getIconContent} from '@components/icon';
import MediaEditorCropRatioIcon from '@/vue/mediaEditor/MediaEditorCropRatioIcon.vue';
import MediaEditorLargeButton from '@/vue/mediaEditor/MediaEditorLargeButton.vue';

defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});
</script>

<template lang="pug">
.media-editor__native-tab.media-editor__crop-tab
  .media-editor__label {{ labels.aspectRatio }}
  MediaEditorLargeButton.media-editor__crop-item(
    v-for="ratio in state.cropRatios"
    :key="ratio.key || 'free'"
    :active="state.cropRatio === ratio.key"
    :disabled="ratio.disabled"
    :label="labels.ratios[ratio.key || 'free']"
    @click="controller.setCropRatio(ratio.key)"
  )
    span.tgico(v-if="!ratio.key") {{ getIconContent('free_transform') }}
    span.tgico(v-else-if="ratio.key === 'original'") {{ getIconContent('image_original') }}
    MediaEditorCropRatioIcon(v-else :ratio="ratio.key")
    span {{ labels.ratios[ratio.key || 'free'] }}
  .media-editor__label {{ labels.transform }}
  MediaEditorLargeButton(:label="labels.rotate" @click="controller.rotateQuarter")
    span.tgico {{ getIconContent('rotate') }}
    span {{ labels.rotate }}
  MediaEditorLargeButton(:label="labels.flip" @click="controller.flipImage")
    span.tgico {{ getIconContent('flip_image_horizontal') }}
    span {{ labels.flip }}
</template>
