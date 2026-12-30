<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getAppWindow} from '@helpers/appWindow';
import Button from '@/vue/common/buttons/Button.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import '@components/popups/peer.scss';
import '@components/popups/confirmation.scss';

const props = defineProps({
  confirmButtonContent: {type: String, required: true},
  description: {type: String, required: true},
  title: {type: String, required: true},
  visible: {type: Boolean, required: true}
});
const emit = defineEmits(['close', 'confirm']);
const cancel = shallowRef();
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
  .popup.popup-peer.popup-confirmation.active.simple-popup(
    v-if="visible"
    role="dialog"
    aria-modal="true"
    :aria-label="title"
    data-testid="passcode-logout-popup"
    @click="onBackdrop"
  )
    .popup-container
      PopupLayout(:title="title" :scrollable="false" gap="md")
        .popup-description {{ description }}
        template(#footer)
          .popup-buttons
            Button.popup-button(
              variant="danger"
              test-id="passcode-logout-confirm"
              @click="emit('confirm')"
            ) {{ confirmButtonContent }}
            button.popup-button.btn.primary(
              ref="cancel"
              type="button"
              @click="emit('close')"
            ) {{ t('Cancel') }}
</template>

<style scoped>
.simple-popup {
  z-index: calc(var(--passcode-lock-screen-z-index, 100000) + 1);
}
</style>
