<script setup>
import {IS_APPLE} from '@environment/userAgent';
import Icon from '@/vue/common/display/Icon.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import {shortcutKeys, toggleShortcutKey} from '@components/vueTabs/passcodeLockModel';

const props = defineProps({
  value: {type: Array, required: true},
  targetKey: {type: String, required: true}
});
const emit = defineEmits(['change']);

function keyAriaLabel(key) {
  if(key === 'Meta') return IS_APPLE ? 'Command' : 'Win';
  return key;
}
</script>

<template lang="pug">
Stack.shortcut-builder(direction="row" gap="md" align="center")
  .shortcut-builder-keys
    button.shortcut-key-button(
      v-for="(key, index) in shortcutKeys"
      :key="key"
      type="button"
      :aria-pressed="props.value.includes(key)"
      :aria-label="keyAriaLabel(key)"
      :data-testid="'passcode-shortcut-key-' + key"
      :class="{'is-first': index === 0, 'is-last': index === shortcutKeys.length - 1, 'is-selected': props.value.includes(key)}"
      @click="emit('change', toggleShortcutKey(props.value, key))"
    )
      Icon(v-if="key === 'Meta'" :name="IS_APPLE ? 'mac_command_key' : 'win_key'" size="lg")
      span(v-else) {{ key }}
  span.shortcut-plus-icon +
  .shortcut-target-key {{ targetKey }}
</template>

<style scoped>
.shortcut-builder-keys {
  display: flex;
  align-items: center;
  gap: var(--ds-space-px);
}

.shortcut-key-button {
  position: relative;
  overflow: hidden;
  width: var(--ds-space-10);
  height: var(--ds-space-9);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  border-radius: var(--ds-radius-2xs);
  color: var(--ds-color-white);
  background-color: hsl(from var(--secondary-color) h s calc(l + 8));
  cursor: pointer;
  transition: background-color var(--ds-duration-md);
}

.shortcut-key-button:hover {
  background-color: hsl(from var(--secondary-color) h s calc(l + 6));
}

.shortcut-key-button.is-selected {
  background-color: hsl(from var(--primary-color) h s calc(l + 5));
}

.shortcut-key-button.is-selected:hover {
  background-color: hsl(from var(--primary-color) h s calc(l + 10));
}

:global(.night) .shortcut-key-button {
  background-color: hsl(from var(--secondary-color) h s calc(l - 23));
}

:global(.night) .shortcut-key-button:hover {
  background-color: hsl(from var(--secondary-color) h s calc(l - 16));
}

:global(.night) .shortcut-key-button.is-selected {
  background-color: var(--primary-color);
}

:global(.night) .shortcut-key-button.is-selected:hover {
  background-color: hsl(from var(--primary-color) h s calc(l + 4));
}

.shortcut-key-button.is-first {
  border-top-left-radius: var(--ds-radius-md);
  border-bottom-left-radius: var(--ds-radius-md);
}

.shortcut-key-button.is-last {
  border-top-right-radius: var(--ds-radius-md);
  border-bottom-right-radius: var(--ds-radius-md);
}

.shortcut-plus-icon {
  font-size: var(--ds-text-2xl);
  color: var(--secondary-text-color);
}

.shortcut-target-key {
  width: var(--ds-space-9);
  height: var(--ds-space-9);
  display: flex;
  justify-content: center;
  align-items: center;
  --border-color: var(--ds-color-gray-100);
  border: var(--ds-border);
  border-radius: var(--ds-radius-md);
  box-shadow: inset 0 0 var(--ds-space-px) var(--ds-black-15);
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-semibold);
  text-transform: uppercase;
  color: var(--secondary-text-color);
}

:global(.night) .shortcut-target-key {
  border-color: hsl(from var(--border-color) h s calc(l - 40));
}
</style>
