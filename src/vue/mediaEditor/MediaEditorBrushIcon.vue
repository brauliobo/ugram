<script setup vapor>
defineProps({brush: {type: String, required: true}});
</script>

<template lang="pug">
svg(width="120" height="48" viewBox="0 0 120 48" fill="none" aria-hidden="true")
  path(v-if="brush === 'arrow'" d="M8 38 102 11m0 0-18 2m18-2-8 17" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round")
  path(v-else-if="brush === 'eraser'" d="m15 35 24-24 18 18-14 14H23Z" fill="currentColor")
  path(v-else-if="brush === 'blur'" d="M8 24h104" stroke="currentColor" stroke-width="18" stroke-linecap="round" opacity=".35")
  path(v-else d="M8 36C32 8 54 42 112 12" stroke="currentColor" :stroke-width="brush === 'brush' ? 12 : brush === 'neon' ? 8 : 5" stroke-linecap="round" :opacity="brush === 'neon' ? .75 : 1")
</template>
