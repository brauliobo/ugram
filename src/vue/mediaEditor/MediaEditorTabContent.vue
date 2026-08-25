<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef} from 'vue';
import MediaEditorAdjustmentsTab from '@/vue/mediaEditor/MediaEditorAdjustmentsTab.vue';
import MediaEditorBrushTab from '@/vue/mediaEditor/MediaEditorBrushTab.vue';
import MediaEditorCropTab from '@/vue/mediaEditor/MediaEditorCropTab.vue';
import MediaEditorStickersTab from '@/vue/mediaEditor/MediaEditorStickersTab.vue';
import MediaEditorTextTab from '@/vue/mediaEditor/MediaEditorTextTab.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  stickerManager: {type: Object, required: true},
  tab: {type: String, required: true}
});
const state = shallowRef(props.controller.getState());
const unsubscribe = props.controller.subscribe(next => state.value = next);
onMounted(() => void props.controller.start());
onBeforeUnmount(() => {
  unsubscribe();
  props.controller.dispose();
});
</script>

<template lang="pug">
MediaEditorAdjustmentsTab(v-if="tab === 'adjustments'" :controller="controller" :labels="labels.adjustments" :state="state")
MediaEditorCropTab(v-else-if="tab === 'crop'" :controller="controller" :labels="labels.crop" :state="state")
MediaEditorTextTab(v-else-if="tab === 'text'" :controller="controller" :labels="labels.text" :state="state")
MediaEditorBrushTab(v-else-if="tab === 'brush'" :controller="controller" :labels="labels.brush" :state="state")
MediaEditorStickersTab(
  v-else
  :controller="controller"
  :labels="labels.stickers"
  :manager="stickerManager"
  :state="state"
)
</template>
