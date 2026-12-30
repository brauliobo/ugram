<script setup>
import {onBeforeUnmount, ref, shallowRef} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';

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
    Icon(:name="active ? 'expand' : 'collapse'")
</template>
