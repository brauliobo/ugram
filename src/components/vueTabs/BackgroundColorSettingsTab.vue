<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref} from 'vue';
import type {ChatBackgroundTabBridge} from '@components/vueTabs/chatBackgroundModel';
import {
  BACKGROUND_COLORS,
  createBackgroundColorController
} from '@components/vueTabs/chatBackgroundModel';

const props = defineProps<{
  tab: ChatBackgroundTabBridge
}>();

const colorPickerHost = ref<HTMLDivElement>();
const gridHost = ref<HTMLDivElement>();
const activeColor = ref<string>();
let controller: ReturnType<typeof createBackgroundColorController> | undefined;

onMounted(() => {
  if(!colorPickerHost.value || !gridHost.value) return;
  controller = createBackgroundColorController({
    tab: props.tab,
    colorPickerHost: colorPickerHost.value,
    grid: gridHost.value,
    onActiveColorChange: (color) => {
      activeColor.value = color;
    }
  });
  controller.mount();
});

onBeforeUnmount(() => {
  controller?.dispose();
  controller = undefined;
});

function selectColor(color: string) {
  controller?.selectColor(color.toLowerCase());
}
</script>

<template lang="pug">
div.background-color-settings(data-testid="background-color-settings")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(ref="colorPickerHost")
  .background-color-grid
    div.search-super-content-media-grid(ref="gridHost" data-testid="background-color-grid")
      .grid-item.background-item(
        v-for="color in BACKGROUND_COLORS"
        :key="color"
        :data-color="color.toLowerCase()"
        :class="{active: activeColor === color.toLowerCase()}"
        @click="selectColor(color)"
      )
        .grid-item-media(:style="{backgroundColor: color}")
</template>
