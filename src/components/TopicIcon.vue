<script setup vapor>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {wrapTopicIcon} from '@components/wrappers/messageActionTextNewUnsafe';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  middleware: {type: Object, default: null},
  topic: {type: Object, required: true}
});

const hostRef = ref(null);
const localMiddleware = getMiddleware();
let renderSeq = 0;

async function renderIcon() {
  const host = hostRef.value;
  if(!host || !props.topic) {
    return;
  }
  const seq = ++renderSeq;
  localMiddleware.clean();
  const mw = localMiddleware.get();
  try {
    const icon = await wrapTopicIcon({
      topic: props.topic,
      middleware: props.middleware || mw
    });
    if(seq !== renderSeq || !host.isConnected) {
      return;
    }
    if(icon) {
      host.replaceChildren(icon);
    } else {
      host.replaceChildren();
    }
  } catch(err) {
    if(seq === renderSeq && host.isConnected) {
      host.replaceChildren();
    }
  }
}

watch(
  () => [props.topic?.id, props.topic?.icon_emoji_id, props.topic?.icon_color, props.topic?.title],
  () => {
    void renderIcon();
  }
);

onMounted(() => {
  void renderIcon();
});

onBeforeUnmount(() => {
  renderSeq += 1;
  localMiddleware.destroy();
});
</script>

<template lang="pug">
span.ugram-topic-icon-host(ref="hostRef" aria-hidden="true")
</template>

<style lang="scss">
.ugram-topic-icon-host {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: var(--ds-space-6);
  height: var(--ds-space-6);
  overflow: hidden;

  .topic-icon,
  .avatar-like {
    width: 100%;
    height: 100%;
  }
}
</style>
