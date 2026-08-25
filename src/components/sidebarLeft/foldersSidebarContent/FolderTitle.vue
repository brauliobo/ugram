<script setup vapor>
import {computed, ref, watch} from 'vue';
import FolderAnimatedIcon from '@components/sidebarLeft/foldersSidebarContent/FolderAnimatedIcon.vue';
import {segmentFolderTitle} from '@components/sidebarLeft/foldersSidebarContent/folderTitleSegments';

const props = defineProps({
  color:             {type: String, required: true},
  controllerFactory: {type: Function, required: false},
  dontAnimate:       {type: Boolean, required: false},
  manager:           {type: Object, required: false},
  title:             {type: Object, required: true}
});

const failedIcons = ref(new Set());
const segments = computed(() => segmentFolderTitle(props.title));

function failIcon(key) {
  failedIcons.value = new Set(failedIcons.value).add(key);
}

watch(() => props.title, () => failedIcons.value = new Set());
</script>

<template lang="pug">
template(v-for="segment in segments" :key="segment.key")
  span(v-if="segment.type === 'text' || failedIcons.has(segment.key)") {{ segment.text }}
  FolderAnimatedIcon.folders-sidebar__folder-item-title-custom-emoji(
    v-else
    :doc-id="segment.documentId"
    :color="color"
    :controller-factory="controllerFactory"
    :size="14"
    :dont-animate="dontAnimate"
    :manager="manager"
    @fail="failIcon(segment.key)"
  )
</template>
