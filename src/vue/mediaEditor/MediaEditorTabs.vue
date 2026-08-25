<script setup vapor>
import {computed, nextTick, useTemplateRef} from 'vue';
import {getIconContent} from '@components/icon';
import {mediaEditorTabs, mediaEditorTabsOrder} from '@components/mediaEditor/controller';

const props = defineProps({
  controller: {type: Object, required: true},
  labels: {type: Object, required: true},
  state: {type: Object, required: true}
});

const underlineStyle = computed(() => ({
  '--tab-progress': mediaEditorTabsOrder.indexOf(props.state.currentTab) / (mediaEditorTabsOrder.length - 1)
}));
const tablist = useTemplateRef('tablist');

async function onKeydown(event) {
  if(!props.controller.handleTabKey(event)) return;
  await nextTick();
  tablist.value?.querySelector('[role="tab"][tabindex="0"]')?.focus();
}
</script>

<template lang="pug">
.media-editor__tabs(ref="tablist" role="tablist" :aria-label="labels.label")
  .media-editor__tabs-item(
    v-for="tab in mediaEditorTabs"
    :key="tab.key"
    :class="{'media-editor__tabs-item--active': state.currentTab === tab.key}"
  )
    button.btn-icon.tgico(
      type="button"
      role="tab"
      :id="'media-editor-tab-' + tab.key"
      :data-tab="tab.key"
      :aria-label="labels[tab.key]"
      :aria-selected="state.currentTab === tab.key ? 'true' : 'false'"
      :aria-controls="'media-editor-panel-' + tab.key"
      :tabindex="state.currentTab === tab.key ? 0 : -1"
      @click="controller.selectTab(tab.key)"
      @keydown="onKeydown"
    ) {{ getIconContent(tab.icon) }}
  .media-editor__tabs-underline.media-editor__tabs-underline--vapor(
    aria-hidden="true"
    :style="underlineStyle"
  )
</template>
