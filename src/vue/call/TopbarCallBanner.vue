<script setup vapor>
import {onBeforeUnmount, onMounted} from 'vue';
import TopbarCallPlate from '@/vue/call/TopbarCallPlate.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  middleware: {type: [Function, Object], required: true},
  onOpen: {type: Function, required: true},
  onSnapshot: {type: Function, default: null}
});

let unsubscribe;

onMounted(() => {
  if(props.onSnapshot) {
    unsubscribe = props.controller.subscribe(props.onSnapshot);
    props.onSnapshot(props.controller.getSnapshot());
  }
});

onBeforeUnmount(() => {
  unsubscribe?.();
});
</script>

<template lang="pug">
TopbarCallPlate(
  :controller="controller"
  :middleware="middleware"
  :on-open="onOpen"
)
</template>
