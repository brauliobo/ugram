<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import backend from '@backend';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  disabled: {type: Boolean, default: false},
  onAction: {type: Function, required: true},
  t: {type: Function, required: true}
});

const menu = ref();
const menuOpen = ref(false);

function runAction(id) {
  menuOpen.value = false;
  return props.onAction(id);
}

function toggleMenu() {
  menuOpen.value = !menuOpen.value;
}

function onDocumentPointerDown(event) {
  if(menuOpen.value && !menu.value?.contains(event.target)) menuOpen.value = false;
}

function onMenuKeydown(event) {
  if(event.key !== 'Escape') return;
  event.preventDefault();
  menuOpen.value = false;
  menu.value?.querySelector('[data-testid="settings-profile-more"]')?.focus();
}

onMounted(() => document.addEventListener('pointerdown', onDocumentPointerDown));
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointerDown));
</script>

<template lang="pug">
.settings-profile-actions(data-testid="settings-profile-actions" aria-label="Profile actions")
  button.settings-profile-action(
    type="button"
    data-testid="settings-profile-qr"
    :disabled="disabled"
    :aria-label="t('QRCode.Title')"
    @click="runAction('qr')"
  )
    Icon(name="qr" size="md")
  button.settings-profile-action(
    type="button"
    data-testid="settings-profile-edit"
    :disabled="disabled"
    :aria-label="t('Edit')"
    @click="runAction('edit')"
  )
    Icon(name="edit" size="md")
  .settings-profile-more(ref="menu" @keydown="onMenuKeydown")
    button.settings-profile-action(
      type="button"
      data-testid="settings-profile-more"
      :disabled="disabled"
      aria-haspopup="menu"
      :aria-expanded="menuOpen"
      :aria-label="t('Chat.More')"
      @click.stop="toggleMenu"
    )
      Icon(name="more" size="md")
    .settings-profile-menu(v-if="menuOpen" role="menu" data-testid="settings-profile-menu")
      button.settings-profile-menu-item(
        v-if="backend.supports('profile.savedMusic')"
        type="button"
        role="menuitem"
        data-testid="settings-profile-music"
        @click="runAction('music')"
      )
        Icon(name="music" size="md")
        span {{ t('SavedMusic') }}
      button.settings-profile-menu-item(
        type="button"
        role="menuitem"
        data-testid="settings-profile-logout"
        @click="runAction('logout')"
      )
        Icon(name="logout" size="md" danger)
        span {{ t('EditAccount.Logout') }}
</template>

<style scoped>
.settings-profile-actions {
  display: flex;
  align-items: center;
  gap: var(--ds-space-0-5);
  flex-shrink: 0;
}

.settings-profile-action {
  display: grid;
  width: var(--ds-control-xl);
  height: var(--ds-control-xl);
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: var(--ds-radius-md);
  color: var(--ds-text-secondary);
  background: transparent;
  cursor: pointer;
}

.settings-profile-action:hover,
.settings-profile-action:focus-visible,
.settings-profile-action[aria-expanded="true"] {
  color: var(--ds-accent-telegram);
  background: var(--ugram-ux-shell-hover-surface, var(--ds-surface-accent-subtle));
}

.settings-profile-action:disabled {
  cursor: default;
  opacity: var(--ds-opacity-disabled);
}

.settings-profile-more {
  position: relative;
}

.settings-profile-menu {
  position: absolute;
  z-index: 4;
  inset-block-start: calc(100% + var(--ds-space-1));
  inset-inline-end: 0;
  min-width: var(--ds-size-180);
  padding: var(--ds-space-1-5);
  border: var(--ds-border-width-hairline) solid var(--ugram-shell-divider, var(--ds-border-default));
  border-radius: var(--ds-radius-lg);
  background: var(--ugram-ux-shell-detail-surface, var(--ds-surface-elevated));
  box-shadow: var(--ds-shadow-md);
}

.settings-profile-menu-item {
  display: flex;
  width: 100%;
  min-height: var(--ds-space-9);
  align-items: center;
  gap: var(--ds-space-2-5);
  padding: var(--ds-space-1-5) var(--ds-space-2-5);
  border: 0;
  border-radius: var(--ds-radius-md);
  color: var(--ds-danger);
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.settings-profile-menu-item:hover,
.settings-profile-menu-item:focus-visible {
  background: var(--ds-hover-danger);
}
</style>
