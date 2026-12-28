<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import Icons from '@/icons';
import {getIconContent} from '@components/icon';
import {TGICO_CLASS} from '@helpers/tgico';
import styles from '@components/iconLibrary/iconLibrary.module.scss';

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
  navigator.clipboard.writeText(icon).then(() => {
    selected.value = icon;
    copied.value = true;
    clearTimeout(timeout);
    timeout = setTimeout(() => {
      copied.value = false;
    }, 2000);
  });
}

onBeforeUnmount(() => {
  clearTimeout(timeout);
});
</script>

<template lang="pug">
div(:class="styles.Popup")
  div(:class="styles.Name") {{ displayName }}
  div(:class="styles.Scrollable")
    div(:class="styles.Grid")
      span(
        v-for="iconName in icons"
        :key="iconName"
        :class="[TGICO_CLASS, styles.Icon]"
        @mouseenter="select(iconName)"
        @click="copy(iconName)"
      ) {{ getIconContent(iconName) }}
</template>
