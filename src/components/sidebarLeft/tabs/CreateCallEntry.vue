<script setup vapor>import CallIcon from '@components/sidebarLeft/tabs/CallIcon.vue';
const props = defineProps({
    disabled: {type: Boolean, default: false},
    onCreate: {type: Function, required: true}
});
</script>

<template lang="pug">
button.calls-create(type="button" data-testid="create-new-call" :disabled="disabled" :aria-busy="disabled" @click="props.onCreate()")
  CallIcon(:icon="'phone'" class="calls-create__icon")
  span Create New Call
</template>
