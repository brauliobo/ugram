<script setup vapor>
import {computed, onBeforeUnmount, shallowRef} from 'vue';
import MediaEditorStickerMedia from '@/vue/mediaEditor/MediaEditorStickerMedia.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  layer: {type: Object, required: true},
  selected: {type: Boolean, default: false},
  stickerManager: {type: Object, required: true}
});

const editable = shallowRef();
const root = shallowRef();
const layerStyle = computed(() => ({
  '--rotation': `${props.layer.processed.rotation / Math.PI * 180}deg`,
  '--scale': props.layer.processed.scale,
  left: `${props.layer.processed.position[0]}px`,
  top: `${props.layer.processed.position[1]}px`
}));
const textStyle = computed(() => props.layer.type === 'text' ? props.controller.getTextStyle(props.layer) : undefined);
const initialLines = computed(() => props.layer.textRenderingInfo?.lines || [{content: ''}]);

function startMove(event) {
  if(event.target.closest('[contenteditable="true"], .media-editor__resizable-container-circle')) return;
  props.controller.startLayerMove(props.layer.id, event);
}

function startResize(handle, event) {
  props.controller.startLayerResize(props.layer.id, handle, event, root.value.getBoundingClientRect());
}

function focusText() {
  props.controller.startTextEdit(props.layer.id);
}

function updateText() {
  props.controller.updateText(props.layer.id, editable.value);
}

function finishText() {
  props.controller.finishText(props.layer.id, editable.value);
}

onBeforeUnmount(() => props.layer.type === 'text' && editable.value?.blur());
</script>

<template lang="pug">
.media-editor__resizable-container(
  ref="root"
  :aria-label="layer.type === 'text' ? labels.text : labels.sticker"
  :aria-selected="selected"
  :data-layer-id="layer.id"
  :style="layerStyle"
  role="group"
  @click.stop="controller.selectLayer(layer.id)"
  @pointerdown.stop="startMove"
  @pointermove.stop="controller.moveLayer($event)"
  @pointerup.stop="controller.endLayer($event)"
  @pointercancel.stop="controller.endLayer($event)"
)
  .media-editor__text-layer(
    v-if="layer.type === 'text'"
    :class="{'media-editor__text-layer--with-bg': layer.textInfo.style === 'background'}"
    :style="textStyle"
  )
    .media-editor__text-layer-layout(
      ref="editable"
      contenteditable="true"
      spellcheck="true"
      translate="no"
      @focus="focusText"
      @input="updateText"
      @blur="finishText"
    )
      div(v-for="(line, index) in initialLines" :key="index") {{ line.content }}
  .media-editor__sticker-layer-content(v-else)
    MediaEditorStickerMedia(
      :autoplay="true"
      :document="layer.sticker"
      :manager="stickerManager"
      :size="500"
      @source="controller.setStickerSource(layer.id, $event)"
    )

  template(v-if="selected")
    .media-editor__resizable-container-border.media-editor__resizable-container-border--vertical.layer-border-left
    .media-editor__resizable-container-border.media-editor__resizable-container-border--vertical.layer-border-right
    .media-editor__resizable-container-border.media-editor__resizable-container-border--horizontal.layer-border-top
    .media-editor__resizable-container-border.media-editor__resizable-container-border--horizontal.layer-border-bottom
    button.media-editor__resizable-container-circle.layer-handle-nw(
      :aria-label="labels.resize"
      type="button"
      @pointerdown.stop="startResize([-1, -1], $event)"
    )
    button.media-editor__resizable-container-circle.layer-handle-ne(
      :aria-label="labels.resize"
      type="button"
      @pointerdown.stop="startResize([1, -1], $event)"
    )
    button.media-editor__resizable-container-circle.layer-handle-sw(
      :aria-label="labels.resize"
      type="button"
      @pointerdown.stop="startResize([-1, 1], $event)"
    )
    button.media-editor__resizable-container-circle.layer-handle-se(
      :aria-label="labels.resize"
      type="button"
      @pointerdown.stop="startResize([1, 1], $event)"
    )
</template>
