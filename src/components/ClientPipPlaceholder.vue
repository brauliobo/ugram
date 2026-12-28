<script setup vapor>
import {computed} from 'vue';
import I18n from '@lib/langPack';
import styles from '@components/clientPipPlaceholder.module.scss';

const props = defineProps({
  onReturn: {type: Function, default: undefined}
});

const titleText = computed(() => I18n.format('ClientPip.PlaceholderTitle', true));
const descriptionText = computed(() => I18n.format('ClientPip.PlaceholderDescription', true));
const buttonText = computed(() => I18n.format('ClientPip.ReturnToTab', true));

function handleReturn() {
  props.onReturn?.();
}
</script>

<template lang="pug">
div(:class="styles.screen")
  div(:class="styles.content")
    div(:class="styles.title") {{ titleText }}
    div(:class="styles.description") {{ descriptionText }}
    button(
      type="button"
      :class="['btn-primary', 'btn-color-primary', styles.button]"
      @click="handleReturn"
    ) {{ buttonText }}
</template>
