<script setup lang="ts">
import {ref} from 'vue';

const clicks = ref(0);

function increment() {
  clicks.value += 1;
}
</script>

<template lang="pug">
section.vue-coexistence-smoke(data-testid="vue-coexistence-smoke" aria-label="Vue and Pug coexistence smoke")
  p Vue and Pug are ready to coexist.
  button(type="button" @click="increment")
    | Clicked {{ clicks }} times
</template>
