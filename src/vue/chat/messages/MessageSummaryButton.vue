<script setup vapor>
import {computed, onBeforeUnmount, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';

const props = defineProps({
  ariaLabel: {type: String, required: true},
  controller: {type: Object, required: true},
  hasPreviousButton: Boolean
});

const active = ref(props.controller.get());
const sparklesHost = shallowRef();
const unsubscribe = props.controller.subscribe(value => {
  active.value = value;
});
const icon = computed(() => getIconContent(active.value ? 'expand' : 'collapse'));

onBeforeUnmount(unsubscribe);
defineExpose({sparklesHost});
</script>

<template lang="pug">
.summarize-container(:class="{'is-last-button': !hasPreviousButton}")
  button.bubble-beside-button.summarize(
    :class="{'bubble-beside-button--not-last': hasPreviousButton}"
    type="button"
    :aria-label="ariaLabel"
    :aria-pressed="active"
    @click="controller.toggle()"
  )
    span(ref="sparklesHost" aria-hidden="true")
    span.tgico(aria-hidden="true") {{ icon }}
</template>
