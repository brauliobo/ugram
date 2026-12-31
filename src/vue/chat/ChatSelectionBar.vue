<script setup>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {i18n} from '@lib/langPack';
import replaceContent from '@helpers/dom/replaceContent';
import Icon from '@/vue/common/display/Icon.vue';
import ripple from '@components/ripple';

const props = defineProps({
  controller: {type: Object, required: true},
  onCancel: {type: Function, required: true},
  onDelete: {type: Function, required: true},
  onForward: {type: Function, required: true},
  onSendNow: {type: Function, required: true},
  onReport: {type: Function, required: true},
  onCopy: {type: Function, required: false},
  onDownload: {type: Function, required: false},
  onNativeShare: {type: Function, required: false}
});

const labelText = (key) => i18n(key)?.textContent || key;
const copyLabel = labelText('Message.Context.Selection.Copy');
const downloadLabel = labelText('Message.Context.Selection.Download');

const snapshot = ref(props.controller.getSnapshot());
const plateEl = ref();
const countEl = ref();

function attachButtonRipples() {
  plateEl.value?.querySelectorAll('button').forEach((button) => {
    if(!button.querySelector('.c-ripple')) {
      ripple(button);
    }
  });
}

function syncCount() {
  if(!countEl.value) return;
  const length = snapshot.value.length;
  const node = snapshot.value.isReport ?
    (length ? i18n('Report2MessagesCount', [length]) : i18n('Chat.Menu.SelectMessages')) :
    i18n('messages', [length]);
  replaceContent(countEl.value, node);
}

const unsubscribe = props.controller.subscribe((next) => {
  snapshot.value = next;
});

onMounted(() => {
  attachButtonRipples();
  syncCount();
});

watch([() => snapshot.value.isReport, () => snapshot.value.length], () => {
  syncCount();
}, {flush: 'post'});

watch(() => snapshot.value.downloadableCount > 0, () => {
  attachButtonRipples();
}, {flush: 'post'});

onBeforeUnmount(() => {
  unsubscribe();
});
</script>

<template lang="pug">
.chat-input-plate.rows-wrapper-row.selection-container(ref="plateEl")
  .chat-input-plate-side
    button.btn-icon.selection-container-close(
      v-if="snapshot.isReport"
      type="button"
      @click="onCancel"
    )
      Icon.button-icon(name="close")
    button.btn-icon.danger.selection-container-delete(
      v-else
      type="button"
      :disabled="snapshot.cantDelete"
      @click="onDelete"
    )
      Icon.button-icon(name="delete")
  .chat-input-plate-center
    button.btn-primary.btn-transparent.text-bold.chat-input-plate-button.selection-container-report(
      v-if="snapshot.isReport"
      type="button"
      :disabled="!snapshot.length"
      @click="onReport"
    )
      .selection-container-count(ref="countEl")
    button.btn-primary.btn-transparent.text-bold.chat-input-plate-button(
      v-else
      type="button"
      @click="onCancel"
    )
      .selection-container-count(ref="countEl")
  .chat-input-plate-side.selection-container-actions
    template(v-if="!snapshot.isReport")
      button.btn-icon.selection-container-copy(
        type="button"
        data-testid="selection-copy-btn"
        :title="copyLabel"
        :aria-label="copyLabel"
        :disabled="snapshot.cantCopy"
        @click="onCopy && onCopy()"
      )
        Icon.button-icon(name="copy")
      button.btn-icon.selection-container-download(
        v-if="snapshot.downloadableCount > 0"
        type="button"
        data-testid="selection-download-btn"
        :title="downloadLabel"
        :aria-label="downloadLabel"
        @click="onDownload && onDownload()"
      )
        Icon.button-icon(name="download")
        span.selection-container-download-badge(
          v-if="snapshot.downloadableCount > 1"
          data-testid="selection-download-count"
          aria-hidden="true"
        ) {{ snapshot.downloadableCount }}
      button.btn-icon.selection-container-send(
        v-if="snapshot.isScheduled"
        type="button"
        :disabled="snapshot.cantSend"
        @click="onSendNow"
      )
        Icon.button-icon(name="send2")
      button.btn-icon.selection-container-share(
        v-if="snapshot.canNativeShare"
        type="button"
        data-testid="selection-native-share-btn"
        title="Share"
        aria-label="Share"
        :disabled="snapshot.cantForward"
        @click="onNativeShare && onNativeShare()"
      )
        Icon.button-icon(name="newtab")
      button.btn-icon.selection-container-forward(
        v-else
        type="button"
        :disabled="snapshot.cantForward"
        @click="onForward"
      )
        Icon.button-icon(name="forward")
</template>

<style scoped>
.selection-container-actions {
  display: flex;
  align-items: center;
  gap: var(--ds-space-0-5);
}

.selection-container-download {
  position: relative;
}

.selection-container-download-badge {
  position: absolute;
  inset-block-start: var(--ds-space-0-5);
  inset-inline-end: var(--ds-space-0-5);
  min-width: var(--ds-space-4);
  height: var(--ds-space-4);
  padding: 0 var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background: var(--primary-color);
  color: var(--badge-text-color, var(--surface-color));
  font-size: var(--ds-text-2xs);
  font-weight: var(--font-weight-bold);
  line-height: var(--ds-space-4);
  text-align: center;
  pointer-events: none;
}
</style>
