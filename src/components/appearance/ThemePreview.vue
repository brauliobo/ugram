<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createChatBackground} from '@components/chat/bubbles/chatBackground';
import themeController from '@helpers/themeController';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({theme: Object, wallpaper: Object});
const {t} = createI18nAdapter();
const host = ref();
let background;

function render() {
  const theme = props.theme || themeController.getTheme();
  themeController.applyTheme(theme, host.value);
  const wallPaper = props.wallpaper || themeController.getThemeSettings(theme).wallpaper ||
    themeController.getThemeSettings(themeController.getTheme()).wallpaper;
  void background.update({theme, wallPaper});
}

onMounted(() => {
  background = createChatBackground({height: 128, width: host.value.clientWidth});
  host.value.prepend(background.element);
  render();
});
watch(() => [props.theme, props.wallpaper], render);
onBeforeUnmount(() => background.destroy());
</script>

<template lang="pug">
.preview(ref="host")
  .sample {{ t('ThemePreviewIncoming') }}
  .sample.out {{ t('ThemePreviewOutgoing') }}
</template>

<style scoped>
.preview {
  position: relative;
  display: grid;
  align-content: center;
  gap: var(--ds-space-2);
  padding: var(--ds-space-3);
  min-height: 8rem;
  border-radius: var(--ds-radius-lg);
  overflow: hidden;
}
.sample {
  position: relative;
  justify-self: start;
  color: var(--primary-text-color);
  background: var(--message-background-color);
  border-radius: var(--ds-radius-lg);
  padding: var(--ds-space-2) var(--ds-space-3);
}
.out { justify-self: end; background: var(--message-out-background-color); }
</style>
