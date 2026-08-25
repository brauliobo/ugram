<script setup vapor>
defineProps({
  label: {
    type: String,
    required: true
  }
});
</script>

<template lang="pug">
button.vapor-pug-fixture(type="button") {{ label }}
</template>
