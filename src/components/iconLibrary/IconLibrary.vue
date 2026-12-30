<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import Icons from '@/icons';
import {copyTextToClipboard} from '@helpers/clipboard';
import Grid from '@/vue/common/layout/Grid.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';

const icons = Object.keys(Icons);
const selected = ref('');
const copied = ref(false);
let timeout;

const displayName = computed(() => {
  const label = selected.value || 'none';
  return copied.value ? `${label} - Copied!` : label;
});

function select(icon) {
  selected.value = icon;
  copied.value = false;
  clearTimeout(timeout);
}

function copy(icon) {
  selected.value = icon;
  copied.value = true;
  clearTimeout(timeout);
  timeout = setTimeout(() => {
    copied.value = false;
  }, 2000);
  copyTextToClipboard(icon).catch(() => {
    copied.value = false;
  });
}

onBeforeUnmount(() => {
  clearTimeout(timeout);
});
</script>

<template lang="pug">
PopupLayout.icon-library-popup(gap="md")
  template(#header="")
    .icon-library-name {{ displayName }}
  Grid.icon-library-grid(min-item-width="var(--ds-space-10)" gap="none")
    Icon.icon-library-icon(
      v-for="iconName in icons"
      :key="iconName"
      :name="iconName"
      interactive
      muted
      @mouseenter="select(iconName)"
      @click="copy(iconName)"
    )
</template>

<style scoped>
.icon-library-popup {
  position: fixed;
  z-index: 1000000;
  right: var(--ds-space-8);
  bottom: var(--ds-space-8);
  height: var(--ds-size-520);
  width: var(--ds-size-520);
  padding: var(--ds-space-8);
  border-radius: var(--ds-radius-xl);
  background-color: var(--surface-color);
  box-shadow: 0 var(--ds-space-0-5) var(--ds-space-1) var(--ds-black-10);
}

.icon-library-name {
  padding: 0 var(--ds-space-1) var(--ds-space-1);
  border-bottom: var(--ds-border-subtle-line);
  color: var(--secondary-text-color);
  font-family: 'Courier New', Courier, monospace;
}

.icon-library-grid {
  grid-auto-rows: var(--ds-space-10);
  place-content: center;
}

.icon-library-icon {
  font-size: calc(var(--ds-space-10) * 0.75);
  line-height: var(--ds-leading-tight);
  pointer-events: initial !important;
}
</style>
