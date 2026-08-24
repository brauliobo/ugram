<script setup lang="ts">
import {IS_APPLE} from '@environment/userAgent';
import {getIconContent} from '@components/icon';
import {shortcutKeys, toggleShortcutKey, type ShortcutKey} from '@components/vueTabs/passcodeLockModel';
import styles from '@components/sidebarLeft/tabs/passcodeLock/shortcutBuilder.module.scss';

const props = defineProps<{value: ShortcutKey[], targetKey: string}>();
const emit = defineEmits<{change: [value: ShortcutKey[]]}>();

function content(key: ShortcutKey) {
  if(key === 'Meta') return getIconContent(IS_APPLE ? 'mac_command_key' : 'win_key');
  return key;
}
</script>

<template lang="pug">
div(:class="styles.Container")
  .keys(:class="styles.KeysContainer")
    button(
      v-for="(key, index) in shortcutKeys"
      :key="key"
      type="button"
      :class="[styles.KeyButton, index === 0 && styles.KeyButtonFirst, index === shortcutKeys.length - 1 && styles.KeyButtonLast, props.value.includes(key) && styles.selected]"
      @click="emit('change', toggleShortcutKey(props.value, key))"
    )
      span.tgico(v-if="key === 'Meta'") {{ content(key) }}
      span(v-else) {{ content(key) }}
  span(:class="styles.PlusIcon") +
  .target(:class="styles.TargetKey") {{ targetKey }}
</template>
