<script setup>
import {computed, onBeforeUnmount} from 'vue';
import Avatar from '@/vue/common/display/Avatar.vue';
import {getMiddleware} from '@helpers/middleware';

const props = defineProps({
  avatarClass: {type: String, default: undefined},
  controllerFactory: {type: Function, required: false},
  fitContainer: {type: Boolean, default: false},
  maxCount: {type: Number, default: 3},
  middleware: {type: [Function, Object], required: false},
  overlap: {type: [Number, String], default: undefined},
  peerIds: {type: Array, default: () => []},
  reverse: {type: Boolean, default: false},
  size: {type: Number, default: 36},
  testId: {type: String, default: undefined},
  withVideo: {type: Boolean, default: false}
});

const ownedMiddleware = props.middleware ? undefined : getMiddleware();
const resolvedMiddleware = computed(() => props.middleware || ownedMiddleware.get());

const visiblePeerIds = computed(() => {
  const list = Array.isArray(props.peerIds) ? props.peerIds : [];
  const limit = Math.max(0, props.maxCount);
  if(!limit) return [];
  return props.reverse ? list.slice().reverse().slice(-limit) : list.slice(0, limit);
});

const overlapValue = computed(() => {
  if(props.overlap === undefined || props.overlap === null || props.overlap === '') return undefined;
  if(typeof props.overlap === 'string') return props.overlap;
  if(props.overlap > 0 && props.overlap < 1) return `calc(var(--avatar-size) * -${props.overlap})`;
  if(props.overlap > 0) return `-${props.overlap}px`;
  return `${props.overlap}px`;
});

const rootStyle = computed(() => {
  const style = {'--avatar-size': `${props.size}px`};
  if(overlapValue.value) style['--margin-right'] = overlapValue.value;
  return style;
});

onBeforeUnmount(() => ownedMiddleware?.destroy());
</script>

<template lang="pug">
.stacked-avatars.ui-stacked-avatars(
  v-if="visiblePeerIds.length"
  :style="rootStyle"
  :data-testid="testId"
)
  .stacked-avatars-avatar-container.ui-stacked-avatars__item(
    v-for="(peerId, idx) in visiblePeerIds"
    :key="peerId"
    :class="{'is-first': idx === 0, 'is-last': idx === visiblePeerIds.length - 1}"
  )
    Avatar.stacked-avatars-avatar(
      :class="avatarClass"
      :controller-factory="controllerFactory"
      :fit-container="fitContainer"
      :middleware="resolvedMiddleware"
      :peer-id="peerId"
      :size="size"
      :with-video="withVideo"
    )
</template>
