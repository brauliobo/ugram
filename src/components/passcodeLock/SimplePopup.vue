<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getAppWindow} from '@helpers/appWindow';
import styles from '@components/passcodeLock/simplePopup.module.scss';

const props = defineProps({
  confirmButtonContent: {type: String, required: true},
  description: {type: String, required: true},
  title: {type: String, required: true},
  visible: {type: Boolean, required: true}
});
const emit = defineEmits(['close', 'confirm']);
const cancel = ref();
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const t = (key) => {
  languageVersion.value;
  return i18nAdapter.t(key);
};

function onBackdrop(event) {
  if(event.target === event.currentTarget) emit('close');
}

function onKeydown(event) {
  if(props.visible && event.key === 'Escape') emit('close');
}

watch(() => props.visible, async(visible) => {
  if(!visible) return;
  await nextTick();
  cancel.value?.focus();
});

onMounted(() => {
  i18nAdapter.subscribe(() => ++languageVersion.value, lifecycle);
  getAppWindow().document.addEventListener('keydown', onKeydown);
});

onBeforeUnmount(() => {
  getAppWindow().document.removeEventListener('keydown', onKeydown);
  lifecycle.dispose();
});
</script>

<template lang="pug">
Teleport(to="body")
  Transition(name="passcode-popup")
    .popup.popup-peer.popup-confirmation.active(
      v-if="visible"
      :class="styles.Popup"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
      data-testid="passcode-logout-popup"
      @click="onBackdrop"
    )
      .popup-container
        .popup-header
          .popup-title {{ title }}
        .popup-description {{ description }}
        .popup-buttons
          button.popup-button.btn.danger(type="button" data-testid="passcode-logout-confirm" @click="emit('confirm')") {{ confirmButtonContent }}
          button.popup-button.btn.primary(ref="cancel" type="button" @click="emit('close')") {{ t('Cancel') }}
</template>
