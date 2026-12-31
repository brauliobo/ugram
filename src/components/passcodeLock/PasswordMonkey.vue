<script setup>
import {onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import PasswordMonkey from '@components/monkeys/password';

const props = defineProps({
  hidden: {type: Boolean, default: false},
  size: {type: Number, default: 100},
  visible: {type: Boolean, default: false}
});
const container = shallowRef();
const loaded = ref(false);
const passwordInputField = {helpers: {passwordVisible: false}};
let monkey;
let disposed = false;

function getElement() {
  return container.value;
}

watch(() => props.visible, (visible) => {
  passwordInputField.helpers.passwordVisible = visible;
  passwordInputField.helpers.onVisibilityClickAdditional?.();
});

onMounted(async() => {
  monkey = new PasswordMonkey(passwordInputField, props.size);
  container.value.prepend(monkey.container);
  try {
    await monkey.load();
    if(!disposed) loaded.value = true;
  } catch(error) {
    if(!disposed) throw error;
  }
});

onBeforeUnmount(() => {
  disposed = true;
  monkey?.remove();
  monkey = undefined;
  container.value?.replaceChildren();
});

defineExpose({getElement});
</script>

<template lang="pug">
.password-monkey(
  ref="container"
  :class="{'is-hidden': hidden}"
  :style="{'--size': `${size}px`}"
  aria-hidden="true"
)
  img.password-monkey__image(v-if="!loaded" :src="'assets/img/password-monkey-closed.png'" alt="")
</template>

<style scoped>
.password-monkey {
  position: relative;
  width: var(--size);
  height: var(--size);
  margin: 0 auto;
  transition: opacity var(--ds-duration-xl), transform var(--ds-duration-xl);
}

.password-monkey.is-hidden {
  transform: scale(0.9);
  opacity: 0;
}

.password-monkey__image {
  position: absolute;
  left: 0;
  top: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
