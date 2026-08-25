<script setup vapor>import {IS_APPLE} from '@environment/userAgent';
import {getIconContent} from '@components/icon';
import {shortcutKeys, toggleShortcutKey} from '@components/vueTabs/passcodeLockModel';
import styles from '@components/sidebarLeft/tabs/passcodeLock/shortcutBuilder.module.scss';
const props = defineProps({
    value: {type: Array, required: true},
    targetKey: {type: String, required: true}
});
const emit = defineEmits(['change']);
function content(key) {
    if(key === 'Meta')
        return getIconContent(IS_APPLE ? 'mac_command_key' : 'win_key');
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
      :aria-pressed="props.value.includes(key)"
      :aria-label="content(key)"
      :data-testid="'passcode-shortcut-key-' + key"
      :class="[styles.KeyButton, index === 0 && styles.KeyButtonFirst, index === shortcutKeys.length - 1 && styles.KeyButtonLast, props.value.includes(key) && styles.selected]"
      @click="emit('change', toggleShortcutKey(props.value, key))"
    )
      span.tgico(v-if="key === 'Meta'") {{ content(key) }}
      span(v-else) {{ content(key) }}
  span(:class="styles.PlusIcon") +
  .target(:class="styles.TargetKey") {{ targetKey }}
</template>
