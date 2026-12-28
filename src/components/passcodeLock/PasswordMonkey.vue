<script setup vapor>
import {onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import PasswordMonkey from '@components/monkeys/password';
import styles from '@components/passcodeLock/passwordMonkeyTsx.module.scss';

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
div(
  ref="container"
  :class="[styles.PasswordMonkey, hidden && styles.hidden]"
  :style="{'--size': `${size}px`}"
  aria-hidden="true"
)
  img(v-if="!loaded" :class="styles.MonkeyImage" src="/assets/img/password-monkey-closed.png" alt="")
</template>
