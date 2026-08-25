<script setup vapor>
import {getIconContent} from '@components/icon';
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
.media-editor__native-tab.media-editor__text-tab
  MediaEditorLargeButton(:label="labels.add" @click="controller.addText")
    span.tgico {{ getIconContent('add') }}
    span {{ labels.add }}
  MediaEditorColorPicker(
    :label="labels.color"
    :model-value="state.text.color"
    :swatches="state.swatches"
    @update:model-value="controller.setTextColor"
  )
  .media-editor__toggle-group-row
    .media-editor__toggle-group(:aria-label="labels.alignment" role="group")
      button.media-editor__toggle-button.tgico(
        v-for="alignment in ['left', 'center', 'right']"
        :key="alignment"
        type="button"
        :aria-label="labels.alignments[alignment]"
        :aria-pressed="state.text.alignment === alignment ? 'true' : 'false'"
        :class="{'media-editor__toggle-button--active': state.text.alignment === alignment}"
        @click="controller.setTextAlignment(alignment)"
      ) {{ getIconContent('align_' + alignment) }}
    .media-editor__toggle-group(:aria-label="labels.style" role="group")
      button.media-editor__toggle-button.tgico(
        v-for="style in ['normal', 'outline', 'background']"
        :key="style"
        type="button"
        :aria-label="labels.styles[style]"
        :aria-pressed="state.text.style === style ? 'true' : 'false'"
        :class="{'media-editor__toggle-button--active': state.text.style === style}"
        @click="controller.setTextStyle(style)"
      ) {{ getIconContent(style === 'normal' ? 'fontframe' : style === 'outline' ? 'fontframe_outline' : 'fontframe_bg') }}
  MediaEditorRangeInput(
    :label="labels.size"
    :min="16"
    :max="64"
    :model-value="state.text.size"
    :color="state.text.color"
    passive-label
    @update:model-value="controller.setTextSize"
  )
  .media-editor__label {{ labels.font }}
  MediaEditorLargeButton(
    v-for="font in state.fonts"
    :key="font.font"
    :active="state.text.font === font.font"
    :label="labels.fonts[font.font]"
    :style="{fontFamily: font.fontFamily, fontWeight: font.fontWeight}"
    @click="controller.setTextFont(font.font)"
  ) {{ labels.fonts[font.font] }}
</template>
