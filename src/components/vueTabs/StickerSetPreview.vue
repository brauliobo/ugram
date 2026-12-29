<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {getIconContent} from '@components/icon';
import StickerMedia from '@components/vueTabs/StickerMedia.vue';
import {createStickerSetPreviewController} from '@components/vueTabs/stickerSetPreviewController';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  closeAfterSend: {type: [Boolean, Function], default: false},
  controllerFactory: {type: Function, required: false},
  eventSource: {type: Object, required: false},
  isEmoji: {type: Boolean, default: false},
  manager: {type: Object, required: true},
  mediaControllerFactory: {type: Function, required: false},
  onSendDocument: {type: Function, required: false},
  set: {type: Object, required: true}
});

const emit = defineEmits(['close', 'error']);
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const dialog = ref();
const closeButton = ref();
const controller = (props.controllerFactory || createStickerSetPreviewController)({
  manager: props.manager,
  eventSource: props.eventSource,
  set: props.set,
  onError: (error) => emit('error', error)
});
const snapshot = shallowRef(controller.getSnapshot());
const unsubscribe = controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);
const previousFocus = document.activeElement;

const isInstalled = computed(() => !!snapshot.value.set?.installed_date);
const actionLabel = computed(() => t(isInstalled.value ? 'RemoveStickersCount' : 'AddStickersCount', [
  t(props.isEmoji ? 'EmojiCount' : 'Stickers', [snapshot.value.set?.count || 0])
]));

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function close() {
  emit('close');
}

function onKeydown(event) {
  if(event.key === 'Escape') {
    event.preventDefault();
    close();
    return;
  }
  if(event.key !== 'Tab' || !dialog.value)
    return;
  const focusable = [...dialog.value.querySelectorAll('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')];
  if(!focusable.length)
    return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if(event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if(!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

async function sendDocument(document, event) {
  if(!props.onSendDocument)
    return;
  const sent = await props.onSendDocument(document.id, event.currentTarget);
  const shouldClose = typeof props.closeAfterSend === 'function' ? await props.closeAfterSend() : props.closeAfterSend;
  if(sent && shouldClose)
    close();
}

onMounted(async() => {
  window.addEventListener('keydown', onKeydown);
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  await controller.load();
  await nextTick();
  closeButton.value?.focus();
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown);
  unsubscribe();
  controller.dispose();
  lifecycle.dispose();
  if(previousFocus instanceof HTMLElement && previousFocus.isConnected)
    previousFocus.focus();
});
</script>

<template lang="pug">
Teleport(to="body")
  .sticker-set-preview-backdrop(data-testid="sticker-set-preview-backdrop" @click.self="close")
    section.sticker-set-preview(
      ref="dialog"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="`sticker-set-preview-title-${String(set.id)}`"
      :dir="i18n.getSnapshot().isRTL ? 'rtl' : 'ltr'"
      data-testid="sticker-set-preview"
      :data-state="snapshot.status"
    )
      header.sticker-set-preview__header
        button.btn-icon.sticker-set-preview__close(ref="closeButton" type="button" :aria-label="t('Close')" data-testid="sticker-set-preview-close" @click="close")
          span.tgico.tgico-close(aria-hidden="true") {{ getIconContent('close') }}
        h2.sticker-set-preview__title(:id="`sticker-set-preview-title-${String(set.id)}`") {{ snapshot.set?.title || t('Loading') }}
      .sticker-set-preview__status(v-if="snapshot.status === 'loading'" role="status" data-testid="sticker-set-preview-loading") {{ t('Loading') }}
      .sticker-set-preview__status(v-else-if="snapshot.status === 'error'" role="alert" data-testid="sticker-set-preview-error") {{ t('Error.AnError') }}
      .sticker-set-preview__status(v-else-if="snapshot.status === 'empty' || !snapshot.documents.length" role="status" data-testid="sticker-set-preview-empty") {{ t(props.isEmoji ? 'AddEmojiNotFound' : 'StickerSet.DontExist') }}
      .sticker-set-preview__grid(v-else data-testid="sticker-set-preview-grid")
        button.sticker-set-preview__item(
          v-for="document in snapshot.documents"
          :key="String(document.id)"
          type="button"
          :disabled="!onSendDocument"
          :aria-label="t(props.isEmoji ? 'Emoji' : 'StickersName')"
          :data-testid="`sticker-set-preview-document-${String(document.id)}`"
          @click="sendDocument(document, $event)"
        )
          StickerMedia(:document="document" :manager="manager" :controller-factory="mediaControllerFactory" :size="72" group="STICKERS-POPUP")
      footer.sticker-set-preview__footer(v-if="snapshot.status === 'ready'")
        button.btn-primary.sticker-set-preview__action(
          type="button"
          :class="isInstalled ? 'btn-color-danger' : 'btn-color-primary'"
          :disabled="snapshot.changing"
          data-testid="sticker-set-preview-toggle"
          @click="controller.toggle"
        ) {{ actionLabel }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.sticker-set-preview-backdrop {
  position: fixed;
  z-index: 1000;
  inset: 0;
  display: grid;
  place-items: center;
  padding: var(--ds-space-4);
  background: var(--ds-black-45);
}

.sticker-set-preview {
  display: grid;
  grid-template-rows: auto minmax(var(--ds-size-128), 1fr) auto;
  width: min(var(--ds-size-480), 100%);
  max-height: min(var(--ds-size-672), calc(100dvh - var(--ds-space-8)));
  overflow: hidden;
  border-radius: var(--ds-radius-lg);
  background: var(--surface-color);
  color: var(--primary-text-color);
  box-shadow: 0 var(--ds-space-2) var(--ds-space-8) var(--ds-black-25);
}

.sticker-set-preview__header {
  display: flex;
  align-items: center;
  min-height: var(--ds-space-14);
  padding-inline: var(--ds-space-2) var(--ds-space-4);
  border-bottom: var(--ds-border);
}

.sticker-set-preview__title {
  overflow: hidden;
  margin: 0;
  font-size: var(--ds-text-xl);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sticker-set-preview__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--ds-size-72), 1fr));
  align-content: start;
  gap: var(--ds-space-1);
  overflow: auto;
  padding: var(--ds-space-3);
}

.sticker-set-preview__item {
  display: grid;
  place-items: center;
  min-width: 0;
  padding: 0;
  border: 0;
  border-radius: var(--ds-radius-md);
  background: transparent;
}

.sticker-set-preview__item:not(:disabled) {
  cursor: pointer;
}

.sticker-set-preview__item:not(:disabled):hover,
.sticker-set-preview__item:not(:disabled):focus-visible {
  background: var(--light-filled-secondary-text-color);
}

.sticker-set-preview__status {
  display: grid;
  place-items: center;
  min-height: var(--ds-size-160);
  padding: var(--ds-space-4);
  color: var(--secondary-text-color);
  text-align: center;
}

.sticker-set-preview__footer {
  padding: var(--ds-space-3);
  border-top: var(--ds-border);
}

.sticker-set-preview__action {
  width: 100%;
}

@media (max-width: bp.$mobile-max) {
  .sticker-set-preview-backdrop {
    align-items: end;
    padding: 0;
  }

  .sticker-set-preview {
    width: 100%;
    max-height: 85dvh;
    border-radius: var(--ds-radius-lg) var(--ds-radius-lg) 0 0;
  }
}
</style>
