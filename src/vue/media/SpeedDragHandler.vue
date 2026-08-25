<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import {getLangText} from '@lib/mediaPlayer/qualityText';

const props = defineProps({model: {type: Object, required: true}});
const state = shallowRef(props.model.getState());
let unsubscribe;
onMounted(() => unsubscribe = props.model.subscribe((next) => state.value = next));
onBeforeUnmount(() => unsubscribe?.());

function formatSpeed(value) {
  return value.toFixed(1).replace(/\.0$/, '');
}
</script>

<template lang="pug">
template(v-if="state.active")
  .speed-drag-handler__speed(
    :style="{'--animation-duration-multiplier': state.speed}"
    role="status"
    aria-live="polite"
    data-testid="speed-drag-value"
  )
    .speed-drag-handler__speed-number {{ formatSpeed(state.speed) }}x
    .speed-drag-handler__speed-arrows
      svg.speed-drag-handler__speed-arrow-right(width="8" height="11" viewBox="0 0 8 11")
        path(opacity=".7" d="M0 1.5v8c0 .824.94 1.295 1.6.8l5.333-4a1 1 0 0 0 0-1.6L1.6.7C.94.206 0 .676 0 1.5" fill="currentColor")
      svg.speed-drag-handler__speed-arrow-right.speed-drag-handler__speed-arrow-right-last(width="8" height="11" viewBox="0 0 8 11")
        path(opacity=".7" d="M0 1.5v8c0 .824.94 1.295 1.6.8l5.333-4a1 1 0 0 0 0-1.6L1.6.7C.94.206 0 .676 0 1.5" fill="currentColor")
  .speed-drag-handler__speed-tip(
    :class="{'speed-drag-handler__speed-tip--visible': !state.hideTip}"
    :style="{'--left': `${state.x}px`, '--top': `${state.y}px`}"
  )
    .speed-drag-handler__speed-tip-arrows
      span.tgico {{ getIconContent('arrow_prev') }}
      span.tgico {{ getIconContent('arrow_next') }}
    .speed-drag-handler__speed-tip-description {{ getLangText('PlaybackRateDragTip') }}
</template>
