<script setup>import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { createChatThemesPickerController } from '@/vue/chat/chatThemesPickerController';
const props = defineProps({
    selectedId: { type: String, required: true },
    baseTheme: { type: String, required: false },
    recenterOnBaseChange: { type: Boolean, required: false, default: false }
});
const emit = defineEmits(["select"]);
const host = ref();
const controller = createChatThemesPickerController({
    selectedId: props.selectedId,
    baseTheme: props.baseTheme,
    recenterOnBaseChange: props.recenterOnBaseChange,
    onSelect: (theme) => emit('select', theme)
});
watch(() => props.selectedId, (selectedId) => controller.setSelectedId(selectedId));
watch(() => props.baseTheme, (baseTheme) => controller.setBaseTheme(baseTheme));
onMounted(() => {
    if (host.value)
        controller.mount(host.value);
});
onBeforeUnmount(() => controller.dispose());</script>

<template lang="pug">
div.chat-themes-picker(ref="host")
</template>
