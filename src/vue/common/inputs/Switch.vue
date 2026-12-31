<script setup>
import {computed, ref} from 'vue';

const props = defineProps({
  checked: {type: Boolean, default: false},
  label: {type: String, default: ''},
  disabled: {type: Boolean, default: false},
  testId: {type: String, default: undefined},
  ariaLabel: {type: String, default: undefined}
});

const emit = defineEmits(['change']);
const el = ref(null);

const resolvedAriaLabel = computed(() => props.ariaLabel || props.label || undefined);

function onToggle(event) {
  if(props.disabled) return;
  emit('change', !props.checked, event);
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
button.ds-switch(
  ref="el"
  type="button"
  role="switch"
  :class="{'is-checked': checked, 'is-disabled': disabled}"
  :aria-checked="checked ? 'true' : 'false'"
  :aria-label="resolvedAriaLabel"
  :data-testid="testId"
  :disabled="disabled"
  @click="onToggle"
)
  span.ds-switch__track(aria-hidden="true")
    span.ds-switch__thumb
  span.ds-switch__label(v-if="label") {{ label }}
  slot
</template>
