<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef} from 'vue';
import MediaEditorFinishButton from '@/vue/mediaEditor/MediaEditorFinishButton.vue';
import MediaEditorToolbar from '@/vue/mediaEditor/MediaEditorToolbar.vue';
import '@components/mediaEditor/mediaEditor.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  stickerManager: {type: Object, required: true},
  toolsController: {type: Object, required: true}
});

const state = shallowRef(props.controller.getState());
const unsubscribe = props.controller.subscribe(nextState => state.value = nextState);

onMounted(() => props.controller.start({keyboardTarget: window, viewportTarget: window}));
onBeforeUnmount(() => {
  unsubscribe();
  props.controller.dispose();
});
</script>

<template lang="pug">
.media-editor__chrome(
  :dir="state.layout.direction"
  :data-layout="state.layout.mode"
  :data-toolbar-placement="state.layout.toolbarPlacement"
)
  MediaEditorToolbar(
    :controller="controller"
    :labels="labels"
    :state="state"
    :sticker-manager="stickerManager"
    :tools-controller="toolsController"
  )
  MediaEditorFinishButton(
    v-if="state.layout.finishPlacement === 'floating'"
    :controller="controller"
    :label="labels.done"
    :state="state"
  )
</template>
