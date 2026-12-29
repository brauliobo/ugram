<script setup>
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import pendingSuggestionClasses from '@components/sidebarLeft/pendingSuggestion.module.scss';

const HAS_CLOSE_CLASS = pendingSuggestionClasses.hasClose;

defineProps({
  closable: {type: Boolean, default: false},
  closeLabel: {type: String, default: 'Close'},
  collapsed: {type: Boolean, default: false},
  collapsedTestId: {type: String, default: 'pending-suggestion-collapsed'},
  danger: {type: Boolean, default: false},
  emoji: {type: String, default: ''},
  subtitle: {type: String, default: ''},
  testId: {type: String, default: 'pending-suggestion'},
  title: {type: String, required: true}
});

const emit = defineEmits(['activate', 'close']);

function handleClose(event) {
  event.stopPropagation();
  emit('close', event);
}
</script>

<template lang="pug">
DsButton.sidebar-suggestion__collapsed(
  v-if="collapsed"
  variant="ghost"
  full-width
  :class="danger ? 'hover-danger-effect' : 'hover-effect'"
  :aria-label="title"
  :test-id="collapsedTestId"
  @click="emit('activate')"
)
  span.emoji(aria-hidden="true") {{ emoji }}
.row.row-with-padding.row-clickable.sidebar-suggestion(
  v-else
  :class="[danger ? 'is-danger' : 'is-secondary', danger ? 'hover-danger-effect' : 'hover-effect', closable && HAS_CLOSE_CLASS]"
  role="button"
  tabindex="0"
  :aria-label="title"
  :data-testid="testId"
  @click="emit('activate')"
  @keydown.enter.prevent="emit('activate')"
  @keydown.space.prevent="emit('activate')"
)
  .row-title
    span.text-bold.sidebar-suggestion__title {{ title }}
  .row-subtitle
    span.sidebar-suggestion__subtitle {{ subtitle }}
  button.btn-icon.sidebar-suggestion__close(
    v-if="closable"
    type="button"
    :aria-label="closeLabel"
    @click="handleClose"
  )
    DsIcon(name="close")
</template>

<style scoped>
.sidebar-suggestion__collapsed {
  height: var(--ds-space-15);
  padding: 0;
  color: inherit;
  font-size: var(--ds-text-3xl);
}

.sidebar-suggestion__collapsed .emoji {
  width: var(--ds-space-6);
  height: var(--ds-space-6);
}

.sidebar-suggestion.is-danger {
  background-color: var(--light-filled-danger-color) !important;
}

.sidebar-suggestion.is-danger .sidebar-suggestion__title {
  color: var(--danger-color);
}

.sidebar-suggestion.is-secondary {
  background-color: var(--light-filled-secondary-text-color) !important;
}

.sidebar-suggestion.hasClose {
  padding-inline-end: var(--ds-space-10);
}

.sidebar-suggestion__subtitle {
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
}

.sidebar-suggestion__close {
  font-size: var(--ds-text-xl);
  padding: var(--ds-space-1-5);
  position: absolute;
  inset-inline-end: var(--ds-space-1);
  top: var(--ds-space-1);
  z-index: 1;
}
</style>
