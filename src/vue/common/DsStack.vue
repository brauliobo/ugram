<script setup>
defineProps({
  direction: {type: String, default: 'column'},
  gap: {type: String, default: 'sm'},
  align: {type: String, default: 'stretch'},
  justify: {type: String, default: 'start'},
  wrap: {type: Boolean, default: false},
  fullWidth: {type: Boolean, default: false}
});
</script>

<template lang="pug">
.ds-stack(
  :class="[`ds-stack--${direction}`, `ds-stack--gap-${gap}`, `ds-stack--align-${align}`, `ds-stack--justify-${justify}`, {'is-wrap': wrap, 'is-full-width': fullWidth}]"
)
  slot
</template>

<style scoped>
.ds-stack {
  display: flex;
  min-width: 0;
  box-sizing: border-box;
}

.ds-stack.is-full-width {
  width: 100%;
}

.ds-stack.is-wrap {
  flex-wrap: wrap;
}

.ds-stack--column {
  flex-direction: column;
}

.ds-stack--row {
  flex-direction: row;
}

.ds-stack--gap-none {
  gap: var(--ds-space-0);
}

.ds-stack--gap-xs {
  gap: var(--ds-space-1);
}

.ds-stack--gap-sm {
  gap: var(--ds-space-2);
}

.ds-stack--gap-md {
  gap: var(--ds-space-3);
}

.ds-stack--gap-lg {
  gap: var(--ds-space-4);
}

.ds-stack--gap-xl {
  gap: var(--ds-space-6);
}

.ds-stack--align-start {
  align-items: flex-start;
}

.ds-stack--align-center {
  align-items: center;
}

.ds-stack--align-end {
  align-items: flex-end;
}

.ds-stack--align-stretch {
  align-items: stretch;
}

.ds-stack--justify-start {
  justify-content: flex-start;
}

.ds-stack--justify-center {
  justify-content: center;
}

.ds-stack--justify-end {
  justify-content: flex-end;
}

.ds-stack--justify-between {
  justify-content: space-between;
}
</style>
