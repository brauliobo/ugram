<script setup vapor>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import lottieLoader from '@lib/lottie/lottieLoader';

const props = defineProps({
  kind: {type: String, required: true},
  size: {type: Number, required: true},
  valueLength: {type: Number, default: 0},
  codeLength: {type: Number, default: 6},
  focused: {type: Boolean, default: false},
  visible: {type: Boolean, default: false}
});
const container = ref();
let animation;
let idleAnimation;
let disposed = false;
let needFrame = 0;

function removeAnimationWhenReady(player) {
  if(!player) return;
  void player.loadPromise.then(() => {
    if(!player.destroyed) player.remove();
  }).catch(() => {});
}

function removeAnimations() {
  removeAnimationWhenReady(animation);
  removeAnimationWhenReady(idleAnimation);
  animation = undefined;
  idleAnimation = undefined;
}

function setTrackingFrame(length) {
  if(!animation) return;
  const max = 45;
  const frame = length ? Math.round(Math.min(max, length) * (165 / max) + 11.33) : 0;
  if(length) {
    idleAnimation?.stop(true);
    if(idleAnimation?.canvas[0]) idleAnimation.canvas[0].style.display = 'none';
    animation.canvas[0].style.display = '';
  }
  animation.setDirection(needFrame > frame ? -1 : 1);
  if(needFrame !== 0 && frame === 0) animation.setSpeed(7);
  needFrame = frame;
  animation.play();
}

function syncTracking() {
  if(props.kind !== 'tracking') return;
  const progress = props.focused ? (props.valueLength ? (1 + props.valueLength) / props.codeLength * 45 : 1) : 0;
  setTrackingFrame(progress);
}

function syncPassword() {
  if(props.kind !== 'password' || !animation) return;
  animation.setDirection(props.visible ? 1 : -1);
  animation.curFrame = props.visible ? 0 : 16;
  needFrame = props.visible ? 16 : 0;
  animation.play();
}

async function load() {
  const mount = container.value;
  if(!mount) return;
  if(props.kind === 'mailbox' || props.kind === 'jolly') {
    animation = await lottieLoader.loadAnimationAsAsset({
      container: mount,
      loop: props.kind === 'jolly',
      autoplay: true,
      width: props.size,
      height: props.size
    }, props.kind === 'mailbox' ? 'Mailbox' : 'jolly_roger');
    if(disposed) {
      removeAnimations();
      return;
    }
    await lottieLoader.waitForFirstFrame(animation);
    if(disposed) removeAnimations();
    return;
  }
  if(props.kind === 'password') {
    animation = await lottieLoader.loadAnimationAsAsset({
      container: mount,
      loop: false,
      autoplay: false,
      width: props.size,
      height: props.size,
      noCache: true
    }, 'TwoFactorSetupMonkeyPeek');
    if(disposed) {
      removeAnimations();
      return;
    }
    animation.addEventListener('enterFrame', (currentFrame) => {
      if((animation.direction === 1 && currentFrame >= needFrame) ||
        (animation.direction === -1 && currentFrame <= needFrame)) {
        animation.setSpeed(1);
        animation.pause();
      }
    });
    await lottieLoader.waitForFirstFrame(animation);
    if(disposed) {
      removeAnimations();
      return;
    }
    syncPassword();
    return;
  }

  [idleAnimation, animation] = await Promise.all([
    lottieLoader.loadAnimationAsAsset({
      container: mount,
      loop: true,
      autoplay: true,
      width: props.size,
      height: props.size
    }, 'TwoFactorSetupMonkeyIdle'),
    lottieLoader.loadAnimationAsAsset({
      container: mount,
      loop: false,
      autoplay: false,
      width: props.size,
      height: props.size
    }, 'TwoFactorSetupMonkeyTracking')
  ]);
  if(disposed) {
    removeAnimations();
    return;
  }
  animation.addEventListener('enterFrame', (currentFrame) => {
    if((animation.direction === 1 && currentFrame >= needFrame) ||
      (animation.direction === -1 && currentFrame <= needFrame)) {
      animation.setSpeed(1);
      animation.pause();
    }
    if(currentFrame === 0 && needFrame === 0 && idleAnimation) {
      idleAnimation.canvas[0].style.display = '';
      idleAnimation.play();
      animation.canvas[0].style.display = 'none';
    }
  });
  if(!props.valueLength) animation.canvas[0].style.display = 'none';
  await Promise.all([
    lottieLoader.waitForFirstFrame(idleAnimation),
    lottieLoader.waitForFirstFrame(animation)
  ]);
  if(disposed) {
    removeAnimations();
    return;
  }
  syncTracking();
}

watch(() => [props.valueLength, props.codeLength, props.focused], syncTracking);
watch(() => props.visible, syncPassword);
onMounted(() => void load().catch((error) => {
  if(!disposed) console.warn('[Auth] illustration unavailable', error);
}));
onBeforeUnmount(() => {
  disposed = true;
  if(animation || idleAnimation) removeAnimations();
});
</script>

<template lang="pug">
div.media-sticker-wrapper(ref="container" aria-hidden="true")
</template>
