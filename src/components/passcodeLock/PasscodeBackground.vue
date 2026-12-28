<script setup vapor>
import {onBeforeUnmount, onMounted, shallowRef} from 'vue';
import {getColorsFromWallPaper} from '@helpers/color';
import themeController from '@helpers/themeController';
import ChatBackgroundGradientRenderer from '@components/chat/gradientRenderer';
import backgroundStyles from '@components/chat/bubbles/chatBackground.module.scss';

const props = defineProps({
  themeSource: {type: Object, default: () => themeController}
});
const layer = shallowRef();
let gradientRenderer;

function rotate() {
  if(!gradientRenderer) return;
  let progress = 0;
  const startedAt = performance.now();
  gradientRenderer.toNextPosition(() => {
    progress = Math.min(1, (performance.now() - startedAt) / 200);
    return progress;
  });
}

onMounted(() => {
  const theme = props.themeSource.getTheme();
  const wallPaper = props.themeSource.getThemeSettings(theme).wallpaper;
  const colors = getColorsFromWallPaper(wallPaper);
  if(!colors || !layer.value) return;
  const created = ChatBackgroundGradientRenderer.create(colors);
  gradientRenderer = created.gradientRenderer;
  created.canvas.classList.add(backgroundStyles.CanvasCommon, backgroundStyles.GradientCanvas);
  layer.value.append(created.canvas);
});

onBeforeUnmount(() => {
  gradientRenderer?.cleanup();
  gradientRenderer = undefined;
  layer.value?.replaceChildren();
});

defineExpose({rotate});
</script>

<template lang="pug">
.passcode-lock-background(ref="layer" :class="backgroundStyles.Layer" aria-hidden="true")
</template>
