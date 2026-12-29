<script setup vapor>
import {onBeforeUnmount, shallowRef} from 'vue';
import multimodalController from '@/ugram/multimodal/controller';
import AccountMenu from '@/ugram/multimodal/AccountMenu.vue';

const snap = shallowRef(multimodalController.getState());
const unsubState = multimodalController.subscribe((nextSnap) => {
  snap.value = nextSnap;
});

onBeforeUnmount(() => {
  unsubState?.();
});
</script>

<template lang="pug">
AccountMenu(:snap="snap" :popover-mode="true")
</template>
