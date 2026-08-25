<script setup vapor>
import MediaEditorBrushIcon from '@/vue/mediaEditor/MediaEditorBrushIcon.vue';
import MediaEditorColorPicker from '@/vue/mediaEditor/MediaEditorColorPicker.vue';
import MediaEditorLargeButton from '@/vue/mediaEditor/MediaEditorLargeButton.vue';
import MediaEditorRangeInput from '@/vue/mediaEditor/MediaEditorRangeInput.vue';

defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});
</script>

<template lang="pug">
.media-editor__native-tab.media-editor__brush-tab
  .media-editor__brush-color(:aria-disabled="state.hasBrushColor ? 'false' : 'true'" :class="{'media-editor__brush-color--disabled': !state.hasBrushColor}")
    MediaEditorColorPicker(
      :label="labels.color"
      :model-value="state.brush.color || '#ffffff'"
      :swatches="state.swatches"
      @update:model-value="controller.setBrushColor"
    )
  MediaEditorRangeInput(
    :label="labels.size"
    :min="2"
    :max="32"
    :model-value="state.brush.size"
    :color="state.brush.color"
    passive-label
    @update:model-value="controller.setBrushSize"
    @change-finish="controller.finishBrushSize"
  )
  .media-editor__label {{ labels.tool }}
  MediaEditorLargeButton.media-editor__brush-button(
    v-for="item in state.brushes"
    :key="item.brush"
    :active="state.brush.brush === item.brush"
    :label="labels.brushes[item.brush]"
    @click="controller.setBrushType(item.brush)"
  )
    .media-editor__brush-button-svg-wrapper(:style="{color: item.color}")
      MediaEditorBrushIcon(:brush="item.brush")
    span {{ labels.brushes[item.brush] }}
</template>
