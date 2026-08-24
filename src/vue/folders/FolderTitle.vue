<script setup lang="ts">
import {onMounted, ref, watch} from 'vue';
import type {TextWithEntities} from '@layer';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import type {Middleware} from '@helpers/middleware';

const props = withDefaults(defineProps<{
  title: TextWithEntities,
  middleware: Middleware,
  textColor?: string
}>(), {
  textColor: 'primary-text-color'
});

const host = ref<HTMLSpanElement>();

function renderTitle() {
  if(!host.value) return;
  host.value.replaceChildren(wrapFolderTitle(props.title, props.middleware, true, {textColor: props.textColor}));
}

watch(() => [props.title, props.textColor], renderTitle, {deep: true});
onMounted(renderTitle);
</script>

<template lang="pug">
span(ref="host") {{ props.title.text }}
</template>
