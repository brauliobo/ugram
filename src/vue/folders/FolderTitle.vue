<script setup>import { onMounted, ref, watch } from 'vue';
import wrapFolderTitle from '@components/wrappers/folderTitle';
const props = defineProps({
    title: { type: Object, required: true },
    middleware: { type: [Function, Object], required: true },
    textColor: { type: String, required: false, default: 'primary-text-color' }
});
const host = ref();
function renderTitle() {
    if (!host.value)
        return;
    host.value.replaceChildren(wrapFolderTitle(props.title, props.middleware, true, { textColor: props.textColor }));
}
watch(() => [props.title, props.textColor], renderTitle, { deep: true });
onMounted(renderTitle);</script>

<template lang="pug">
span(ref="host") {{ props.title.text }}
</template>
