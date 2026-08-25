<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';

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
    span.tgico(aria-hidden="true") {{ getIconContent('qr') }}
  button.settings-profile-action(
    type="button"
    data-testid="settings-profile-edit"
    :disabled="disabled"
    :aria-label="t('Edit')"
    @click="runAction('edit')"
  )
    span.tgico(aria-hidden="true") {{ getIconContent('edit') }}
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
      span.tgico(aria-hidden="true") {{ getIconContent('more') }}
    .settings-profile-menu(v-if="menuOpen" role="menu" data-testid="settings-profile-menu")
      button.settings-profile-menu-item(
        type="button"
        role="menuitem"
        data-testid="settings-profile-logout"
        @click="runAction('logout')"
      )
        span.tgico.logout(aria-hidden="true")
        span {{ t('EditAccount.Logout') }}
</template>

<style scoped>
.settings-profile-actions {
  display: flex;
  align-items: center;
  gap: .25rem;
}

.settings-profile-action {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  place-items: center;
  border: 0;
  border-radius: var(--ugram-shell-control-radius, .75rem);
  color: var(--secondary-text-color);
  background: transparent;
  cursor: pointer;
}

.settings-profile-action:hover,
.settings-profile-action:focus-visible,
.settings-profile-action[aria-expanded="true"] {
  color: var(--primary-color);
  background: var(--ugram-ux-shell-hover-surface, rgba(var(--primary-color-rgb), .08));
}

.settings-profile-action:disabled {
  cursor: default;
  opacity: .55;
}

.settings-profile-action .tgico {
  font-size: 1.25rem;
}

.settings-profile-more {
  position: relative;
}

.settings-profile-menu {
  position: absolute;
  z-index: 4;
  inset-block-start: calc(100% + .25rem);
  inset-inline-end: 0;
  min-width: 11rem;
  padding: .375rem;
  border: 1px solid var(--ugram-shell-divider, var(--border-color));
  border-radius: var(--ugram-shell-control-radius, .75rem);
  background: var(--ugram-ux-shell-detail-surface, var(--surface-color));
  box-shadow: 0 .5rem 1.5rem rgba(0, 0, 0, .18);
}

.settings-profile-menu-item {
  display: flex;
  width: 100%;
  min-height: 2.5rem;
  align-items: center;
  gap: .75rem;
  padding: .5rem .75rem;
  border: 0;
  border-radius: calc(var(--ugram-shell-control-radius, .75rem) - .25rem);
  color: var(--danger-color, #e53935);
  background: transparent;
  font: inherit;
  cursor: pointer;
}

.settings-profile-menu-item:hover,
.settings-profile-menu-item:focus-visible {
  background: rgba(var(--danger-color-rgb, 229, 57, 53), .1);
}
</style>
