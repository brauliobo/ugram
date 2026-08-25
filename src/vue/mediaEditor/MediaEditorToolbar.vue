<script setup vapor>
import MediaEditorTabs from '@/vue/mediaEditor/MediaEditorTabs.vue';
import MediaEditorTabContent from '@/vue/mediaEditor/MediaEditorTabContent.vue';
import MediaEditorTopbar from '@/vue/mediaEditor/MediaEditorTopbar.vue';

defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true},
  stickerManager: {type: Object, required: true},
  toolsController: {type: Object, required: true}
});
</script>

<template lang="pug">
.media-editor__toolbar(:data-collapsible="state.layout.mode === 'phone' ? 'true' : 'false'")
  .media-editor__toolbar-draggable(aria-hidden="true")
  MediaEditorTopbar(:controller="controller" :labels="labels" :state="state")
  MediaEditorTabs(:controller="controller" :labels="labels.tabs" :state="state")
  .media-editor__tab-content
    .media-editor__tab-content-scrollable-content(
      role="tabpanel"
      :id="'media-editor-panel-' + state.currentTab"
      :aria-labelledby="'media-editor-tab-' + state.currentTab"
    )
      MediaEditorTabContent(
        :controller="toolsController"
        :labels="labels.tools"
        :sticker-manager="stickerManager"
        :tab="state.currentTab"
      )
</template>
