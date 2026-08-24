<script setup>import { onBeforeUnmount, onMounted, ref } from 'vue';
import { BACKGROUND_COLORS, createBackgroundColorController } from '@components/vueTabs/chatBackgroundModel';
const props = defineProps({
    tab: { type: Object, required: true }
});
const colorPickerHost = ref();
const gridHost = ref();
const activeColor = ref();
let controller;
onMounted(() => {
    if (!colorPickerHost.value || !gridHost.value)
        return;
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
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    controller = undefined;
});
function selectColor(color) {
    controller === null || controller === void 0 ? void 0 : controller.selectColor(color.toLowerCase());
}</script>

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
