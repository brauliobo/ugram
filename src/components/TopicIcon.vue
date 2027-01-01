<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import {getMiddleware} from '@helpers/middleware';
import backend from '@backend';

const props = defineProps({
  middleware: {type: [Function, Object], default: null},
  topic: {type: Object, required: true}
});

const hostRef = ref(null);
let activeMiddlewareHelper;
let pendingMiddlewareHelper;
let renderSeq = 0;

function disposePendingMiddleware() {
  pendingMiddlewareHelper?.destroy();
  pendingMiddlewareHelper = undefined;
}

function disposeActiveMiddleware() {
  activeMiddlewareHelper?.destroy();
  activeMiddlewareHelper = undefined;
}

function createRenderMiddleware() {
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

async function renderIcon() {
  const host = hostRef.value;
  if(!host) {
    return;
  }
  const seq = ++renderSeq;
  disposePendingMiddleware();
  if(!props.topic) {
    disposeActiveMiddleware();
    host.replaceChildren();
    return;
  }
  const middlewareHelper = createRenderMiddleware();
  if(!middlewareHelper) {
    return;
  }
  pendingMiddlewareHelper = middlewareHelper;
  const mw = middlewareHelper.get();
  try {
    const icon = await wrapTopicIcon({
      topic: props.topic,
      middleware: mw
    });
    if(seq !== renderSeq || !mw() || !host.isConnected) {
      if(pendingMiddlewareHelper === middlewareHelper) {
        pendingMiddlewareHelper = undefined;
      }
      middlewareHelper.destroy();
      return;
    }
    pendingMiddlewareHelper = undefined;
    const previousMiddlewareHelper = activeMiddlewareHelper;
    activeMiddlewareHelper = middlewareHelper;
    if(icon) {
      host.replaceChildren(icon);
    } else {
      host.replaceChildren();
    }
    previousMiddlewareHelper?.destroy();
  } catch(err) {
    if(pendingMiddlewareHelper === middlewareHelper) {
      pendingMiddlewareHelper = undefined;
    }
    middlewareHelper.destroy();
    if(seq === renderSeq && host.isConnected) {
      disposeActiveMiddleware();
      host.replaceChildren();
    }
  }
}

watch(
  [
    () => props.topic?.id,
    () => backend.model.dialog.topicIcon(props.topic)?.emojiId,
    () => backend.model.dialog.topicIcon(props.topic)?.color,
    () => props.topic?.title
  ],
  () => {
    void renderIcon();
  }
);

onMounted(() => {
  void renderIcon();
});

onBeforeUnmount(() => {
  renderSeq += 1;
  disposePendingMiddleware();
  disposeActiveMiddleware();
});
</script>

<template lang="pug">
span.ugram-topic-icon-host(ref="hostRef" aria-hidden="true")
</template>

<style lang="scss">
.ugram-topic-icon-host {
  --size: var(--ds-space-6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: var(--size);
  height: var(--size);
  overflow: hidden;

  .topic-icon,
  .avatar-like {
    --size: inherit;
  }
}
</style>
