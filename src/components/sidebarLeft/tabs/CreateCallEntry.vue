<script setup lang="ts">
import CallIcon from '@components/sidebarLeft/tabs/CallIcon.vue';

const props = defineProps<{onCreate: () => void}>();
</script>

<template lang="pug">
button.calls-create(type="button" data-testid="create-new-call" @click="props.onCreate()")
  CallIcon(:icon="'phone'" class="calls-create__icon")
  span Create New Call
</template>
