<script setup>
import {ref} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  icon: {type: String, required: true},
  ariaLabel: {type: String, required: true},
  disabled: {type: Boolean, default: false},
  busy: {type: Boolean, default: false},
  fixed: {type: Boolean, default: false},
  visible: {type: Boolean, default: true},
  testId: {type: String, default: undefined}
});

const emit = defineEmits(['click']);
const el = ref(null);

function onClick(event) {
  if(props.disabled || props.busy) return;
  emit('click', event);
}

defineExpose({
  el,
  get $el() {
    return el.value;
  },
  focus: () => el.value?.focus?.(),
  scrollIntoView: (...args) => el.value?.scrollIntoView?.(...args)
});
</script>

<template lang="pug">
button.ds-fab.btn-circle.btn-corner.z-depth-1(
  ref="el"
  type="button"
  :class="{'is-fixed': fixed, 'is-visible': visible}"
  :disabled="disabled || busy"
  :aria-busy="busy ? 'true' : undefined"
  :aria-label="ariaLabel"
  :data-testid="testId"
  @click="onClick"
)
  Icon(:name="icon" size="xl")
</template>

<style scoped>
.ds-fab {
  align-items: center;
  display: inline-flex;
  justify-content: center;
}

.ds-fab.is-fixed {
  bottom: var(--ds-space-4);
  inset-inline-end: var(--ds-space-4);
  position: fixed;
  z-index: 3;
}
</style>
