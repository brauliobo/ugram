<script setup>
import {ref} from 'vue';
import Avatar from '@/vue/common/display/Avatar.vue';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  busy: {type: Boolean, default: false},
  controllerFactory: {type: Function, required: false},
  disabled: {type: Boolean, default: false},
  initials: {type: String, default: ''},
  label: {type: String, required: true},
  middleware: {type: [Function, Object], required: true},
  overlay: {type: Boolean, default: false},
  peerId: {type: [Number, Object], required: true},
  previewUrl: {type: String, default: ''},
  size: {type: Number, default: 120},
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
button.ui-avatar-picker.avatar-edit(
  ref="el"
  type="button"
  :disabled="disabled || busy"
  :aria-busy="busy ? 'true' : undefined"
  :aria-label="label"
  :data-testid="testId"
  :style="{'--avatar-picker-size': `${size}px`}"
  @click="onClick"
)
  img.ui-avatar-picker__preview.avatar-edit-canvas(v-if="previewUrl" :src="previewUrl" alt="")
  span.ui-avatar-picker__initials(v-else-if="initials" aria-hidden="true") {{ initials }}
  Avatar.ui-avatar-picker__avatar(
    v-else
    :controller-factory="controllerFactory"
    :fit-container="true"
    :middleware="middleware"
    :peer-id="peerId"
    :size="size"
  )
  span.avatar-edit-overlay(v-if="overlay" aria-hidden="true")
  Icon.avatar-edit-icon(name="cameraadd" size="2xl")
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;

.ui-avatar-picker {
  position: relative;
  display: grid;
  width: var(--avatar-picker-size, var(--ds-size-120));
  height: var(--avatar-picker-size, var(--ds-size-120));
  padding: 0;
  margin: var(--ds-space-4) auto;
  overflow: hidden;
  border: 0;
  border-radius: var(--ds-radius-round);
  background: transparent;
  place-items: center;
  cursor: pointer;
}

.ui-avatar-picker:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-0-75);
}

.ui-avatar-picker__preview,
.ui-avatar-picker__avatar,
.ui-avatar-picker__avatar :deep(.avatar),
.ui-avatar-picker__avatar :deep(.session-avatar) {
  width: 100%;
  height: 100%;
}

.ui-avatar-picker__preview {
  object-fit: cover;
}

.ui-avatar-picker__initials {
  color: var(--ds-color-white);
  font-size: var(--ds-text-5xl);
}

.avatar-edit-overlay {
  position: absolute;
  inset: 0;
  background: var(--ds-black-30);
}

.avatar-edit-icon {
  position: absolute;
  inset: var(--ds-pct-50) auto auto var(--ds-pct-50);
  color: var(--ds-color-white);
  font-size: var(--ds-text-5xl);
  transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50));
}

@media (max-width: bp.$mobile-max) {
  .ui-avatar-picker {
    margin-block: var(--ds-space-4);
  }
}
</style>
