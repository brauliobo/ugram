<script setup vapor>
import {useTemplateRef} from 'vue';

defineOptions({
  name: 'VaporRootShell'
});

defineProps({
  component: {
    type: [Object, Function],
    required: true
  },
  componentProps: {
    type: Object,
    default: undefined
  }
});

const mountedComponent = useTemplateRef('mountedComponent');

defineExpose({
  getMountedComponent() {
    return mountedComponent.value;
  }
});
</script>

<template lang="pug">
component(
  :is="component"
  ref="mountedComponent"
  v-bind="componentProps"
)
</template>
