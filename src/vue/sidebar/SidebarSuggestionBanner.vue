<script setup vapor>
import {getIconContent} from '@components/icon';
import styles from '@components/sidebarLeft/pendingSuggestion.module.scss';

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
button(
  v-if="collapsed"
  type="button"
  :class="[styles.collapsed, danger ? 'hover-danger-effect' : 'hover-effect']"
  :aria-label="title"
  :data-testid="collapsedTestId"
  @click="emit('activate')"
)
  span.emoji(aria-hidden="true") {{ emoji }}
.row.row-with-padding.row-clickable(
  v-else
  :class="[styles.suggestion, danger ? styles.danger : styles.secondary, danger ? 'hover-danger-effect' : 'hover-effect', closable && styles.hasClose]"
  role="button"
  tabindex="0"
  :aria-label="title"
  :data-testid="testId"
  @click="emit('activate')"
  @keydown.enter.prevent="emit('activate')"
  @keydown.space.prevent="emit('activate')"
)
  .row-title
    span.text-bold(:class="styles.suggestionTitle") {{ title }}
  .row-subtitle
    span(:class="styles.suggestionSubtitle") {{ subtitle }}
  button.btn-icon(
    v-if="closable"
    type="button"
    :class="styles.close"
    :aria-label="closeLabel"
    @click="handleClose"
  )
    span.tgico(aria-hidden="true") {{ getIconContent('close') }}
</template>
