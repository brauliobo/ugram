<script setup>
import {computed} from 'vue';

const props = defineProps({
  columns: {type: [Number, String], default: 'auto'},
  minItemWidth: {type: String, default: undefined},
  gap: {type: String, default: 'sm'},
  scrollable: {type: Boolean, default: false},
  align: {type: String, default: 'stretch'}
});

const gridStyle = computed(() => {
  const style = {};
  if(props.minItemWidth) {
    style.gridTemplateColumns = `repeat(auto-fill, minmax(${props.minItemWidth}, 1fr))`;
  } else if(typeof props.columns === 'number' && props.columns > 0) {
    style.gridTemplateColumns = `repeat(${props.columns}, minmax(0, 1fr))`;
  } else if(typeof props.columns === 'string' && props.columns !== 'auto') {
    style.gridTemplateColumns = props.columns;
  }
  if(props.align && props.align !== 'stretch') {
    style.alignItems = props.align;
  }
  return style;
});
</script>

<template lang="pug">
.ds-grid(
  :class="[`ds-grid--gap-${gap}`, {'is-scrollable': scrollable}]"
  :style="gridStyle"
)
  slot
</template>

<style scoped>
.ds-grid {
  display: grid;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.ds-grid--gap-none {
  gap: var(--ds-space-0);
}

.ds-grid--gap-xs {
  gap: var(--ds-space-1);
}

.ds-grid--gap-sm {
  gap: var(--ds-space-2);
}

.ds-grid--gap-md {
  gap: var(--ds-space-3);
}

.ds-grid--gap-lg {
  gap: var(--ds-space-4);
}

.ds-grid.is-scrollable {
  overflow-x: hidden;
  overflow-y: auto;
  scrollbar-width: thin;
}
</style>
