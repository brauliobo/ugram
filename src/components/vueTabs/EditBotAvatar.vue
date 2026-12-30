<script setup>
import Icon from '@/vue/common/display/Icon.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';

defineProps({
  disabled: {type: Boolean, required: false},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  previewUrl: {type: String, required: false},
  uploadLabel: {type: String, required: true}
});
const emit = defineEmits(['pick']);
</script>

<template lang="pug">
button.edit-bot-avatar.avatar-edit(
  type="button"
  :disabled="disabled"
  :aria-label="uploadLabel"
  data-testid="edit-bot-avatar"
  @click="emit('pick')"
)
  img.edit-bot-avatar-preview(v-if="previewUrl" :src="previewUrl" alt="")
  SessionAvatar(v-else="" :peer-id="peerId" :size="120" :middleware="middleware")
  span.avatar-edit-overlay(aria-hidden="true")
  Icon.avatar-edit-icon(name="cameraadd" size="2xl")
</template>

<style scoped>
.edit-bot-avatar {
  position: relative;
  display: block;
  width: var(--ds-size-120);
  height: var(--ds-size-120);
  padding: 0;
  margin: var(--ds-space-4) auto;
  overflow: hidden;
  border: 0;
  border-radius: var(--ds-radius-round);
  background: transparent;
  cursor: pointer;
}

.edit-bot-avatar:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-0-75);
}

.edit-bot-avatar-preview,
.edit-bot-avatar :deep(.session-avatar),
.edit-bot-avatar :deep(.avatar-new) {
  width: 100%;
  height: 100%;
  object-fit: cover;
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
</style>
