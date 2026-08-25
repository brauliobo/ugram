<script setup vapor>
import {mediaEditorAdjustmentConfig} from '@components/mediaEditor/adjustmentConfig';
import MediaEditorRangeInput from '@/vue/mediaEditor/MediaEditorRangeInput.vue';
import MediaEditorStepInput from '@/vue/mediaEditor/MediaEditorStepInput.vue';

defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});
</script>

<template lang="pug">
.media-editor__native-tab.media-editor__adjustments-tab
  MediaEditorStepInput(
    v-if="state.canShowQuality"
    :label="labels.quality"
    :model-value="state.videoQuality"
    :steps="state.qualitySteps"
    @update:model-value="controller.setVideoQuality"
  )
  .media-editor__native-control(v-for="adjustment in mediaEditorAdjustmentConfig" :key="adjustment.key")
    MediaEditorRangeInput(
      :label="labels[adjustment.key]"
      :min="adjustment.to100 ? 0 : -50"
      :max="adjustment.to100 ? 100 : 50"
      :model-value="state.adjustments[adjustment.key]"
      @update:model-value="controller.previewAdjustment(adjustment.key, $event)"
      @change-finish="controller.commitAdjustment(adjustment.key, $event)"
    )
</template>
