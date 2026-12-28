<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import ripple from '@components/ripple';

const props = defineProps({
  controller: {type: Object, required: true},
  onOpen: {type: Function, required: true},
  onClose: {type: Function, required: true}
});

const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const avatarsSlot = ref();
const primaryButton = ref();
const closeIcon = getIconContent('close');

const titleText = computed(() => {
  languageVersion.value;
  return i18n.t('Chat.Header.RequestToJoin', [snapshot.value.length || 0]);
});

function syncAvatars() {
  const slot = avatarsSlot.value;
  if(!slot) return;
  if(snapshot.value.avatarsContainer) {
    slot.replaceChildren(snapshot.value.avatarsContainer);
  } else {
    slot.replaceChildren();
  }
}

const unsubscribe = props.controller.subscribe((next) => {
  snapshot.value = next;
});
i18n.subscribe(() => languageVersion.value++, lifecycle);

onMounted(() => {
  if(primaryButton.value) {
    ripple(primaryButton.value);
  }
  syncAvatars();
});

watch(() => snapshot.value.avatarsContainer, () => {
  syncAvatars();
}, {flush: 'post'});

onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.pinned-requests-avatars(ref="avatarsSlot" style="display: contents")
button.btn-primary.btn-transparent.pinned-container-primary-button.pinned-requests-primary-button(
  ref="primaryButton"
  type="button"
  :class="{hide: !snapshot.hasData}"
  @click="onOpen"
)
  span.text-overflow-no-wrap {{ titleText }}
button.btn-icon.pinned-container-close.pinned-requests-close(
  type="button"
  aria-label="Close"
  @click="onClose"
)
  span.tgico.button-icon(aria-hidden="true") {{ closeIcon }}
</template>
