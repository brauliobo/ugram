<script setup lang="ts">
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {BaseTheme, Theme} from '@layer';
import {createChatThemesPickerController} from '@/vue/chat/chatThemesPickerController';

const props = withDefaults(defineProps<{
  selectedId: string,
  baseTheme?: BaseTheme['_'],
  recenterOnBaseChange?: boolean
}>(), {
  recenterOnBaseChange: false
});

const emit = defineEmits<{
  select: [theme: Theme]
}>();

const host = ref<HTMLDivElement>();
const controller = createChatThemesPickerController({
  selectedId: props.selectedId,
  baseTheme: props.baseTheme,
  recenterOnBaseChange: props.recenterOnBaseChange,
  onSelect: (theme) => emit('select', theme)
});

watch(() => props.selectedId, (selectedId) => controller.setSelectedId(selectedId));
watch(() => props.baseTheme, (baseTheme) => controller.setBaseTheme(baseTheme));

onMounted(() => {
  if(host.value) controller.mount(host.value);
});

onBeforeUnmount(() => controller.dispose());
</script>

<template lang="pug">
div.chat-themes-picker(ref="host")
</template>
