<script setup vapor>
import {computed, onMounted, ref} from 'vue';
import classNames from '@helpers/string/classNames';
import {appendContent} from '@helpers/dom/appendContent';
import {getIconContent} from '@components/icon';

const props = defineProps({
  animation: {type: String, default: 'slide'},
  extraClass: {type: String, default: ''},
  icon: {type: String, default: ''},
  textElement: {default: null},
  subtitleElement: {default: null},
  rightElement: {default: null}
});

const tooltipRef = ref(null);
const textRef = ref(null);
const mainRef = ref(null);
const subtitleRef = ref(null);
const rightRef = ref(null);

const hasSubtitle = computed(() => Boolean(props.subtitleElement));
const iconChar = computed(() => (props.icon ? getIconContent(props.icon) : ''));
const rootClass = computed(() => classNames(
  'tooltip',
  'tooltip-top',
  props.icon && 'tooltip-with-icon',
  'chat-toast',
  `chat-toast--${props.animation || 'slide'}`,
  props.extraClass,
  'mounted'
));

onMounted(() => {
  if(hasSubtitle.value) {
    if(mainRef.value) appendContent(mainRef.value, props.textElement);
    if(subtitleRef.value) appendContent(subtitleRef.value, props.subtitleElement);
  } else if(textRef.value) {
    appendContent(textRef.value, props.textElement);
  }
  if(rightRef.value && props.rightElement) {
    appendContent(rightRef.value, props.rightElement);
  }
});

function getElement() {
  return tooltipRef.value;
}

defineExpose({getElement});
</script>

<template lang="pug">
div(
  ref="tooltipRef"
  :class="rootClass"
  role="status"
  aria-live="polite"
)
  .tooltip-part.tooltip-background
  span.tooltip-part.tooltip-notch
  .tooltip-part.tooltip-text(ref="textRef")
    span.tgico.tooltip-icon(v-if="icon" aria-hidden="true") {{ iconChar }}
    div(v-if="hasSubtitle" ref="mainRef")
    .tooltip-subtitle(v-if="hasSubtitle" ref="subtitleRef")
  .tooltip-part.tooltip-right(v-if="rightElement" ref="rightRef")
</template>
