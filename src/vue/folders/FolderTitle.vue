<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import wrapFolderTitle from '@components/wrappers/folderTitle';
import {getMiddleware} from '@helpers/middleware';
import backend from '@backend';

const props = defineProps({
  title: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  textColor: {type: String, required: false, default: 'primary-text-color'}
});

const host = ref();
let activeMiddlewareHelper;
let lastSignature;

function getTitleSignature(title, textColor) {
  if(typeof title === 'string') {
    return `${textColor}\0${title}`;
  }
  const text = title?.text || '';
  const entities = Array.isArray(title?.entities) ? title.entities : [];
  const entitySignature = entities.map((entity) => (
    `${backend.model.entity.kind(entity)}:${entity.offset ?? ''}:${entity.length ?? ''}:${backend.model.media.customEmojiId(entity) ?? ''}:${entity.url ?? ''}`
  )).join(',');
  return `${textColor}\0${text}\0${entitySignature}`;
}

function createChildMiddleware() {
  const parent = props.middleware;
  if(typeof parent === 'function') {
    if(!parent()) return null;
    if(typeof parent.create === 'function') {
      return parent.create();
    }
  } else if(typeof parent?.get === 'function') {
    const mw = parent.get();
    if(!mw()) return null;
    if(typeof mw.create === 'function') {
      return mw.create();
    }
  }
  return getMiddleware();
}

function renderTitle() {
  if(!host.value) {
    return;
  }
  const signature = getTitleSignature(props.title, props.textColor);
  if(signature === lastSignature && activeMiddlewareHelper) {
    return;
  }
  const nextMiddlewareHelper = createChildMiddleware();
  if(!nextMiddlewareHelper) {
    return;
  }
  let fragment;
  try {
    fragment = wrapFolderTitle(props.title, nextMiddlewareHelper.get(), true, {textColor: props.textColor});
  } catch(error) {
    nextMiddlewareHelper.destroy();
    throw error;
  }
  const previousMiddlewareHelper = activeMiddlewareHelper;
  activeMiddlewareHelper = nextMiddlewareHelper;
  lastSignature = signature;
  host.value.replaceChildren(fragment);
  previousMiddlewareHelper?.destroy();
}

watch(() => getTitleSignature(props.title, props.textColor), renderTitle);
onMounted(renderTitle);
onBeforeUnmount(() => {
  activeMiddlewareHelper?.destroy();
  activeMiddlewareHelper = undefined;
  lastSignature = undefined;
  host.value?.replaceChildren();
});
</script>

<template lang="pug">
span(ref="host")
</template>
