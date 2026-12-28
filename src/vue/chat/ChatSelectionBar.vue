<script setup vapor>
import {onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {i18n} from '@lib/langPack';
import replaceContent from '@helpers/dom/replaceContent';
import Icons from '@/icons';
import ripple from '@components/ripple';

const props = defineProps({
  controller: {type: Object, required: true},
  onCancel: {type: Function, required: true},
  onDelete: {type: Function, required: true},
  onForward: {type: Function, required: true},
  onSendNow: {type: Function, required: true},
  onReport: {type: Function, required: true}
});

const iconChar = (name) => String.fromCharCode(parseInt(Icons[name], 16));
const closeIcon = iconChar('close');
const deleteIcon = iconChar('delete');
const sendIcon = iconChar('send2');
const forwardIcon = iconChar('forward');

const snapshot = ref(props.controller.getSnapshot());
const plateEl = ref();
const countEl = ref();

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
  plateEl.value?.querySelectorAll('button').forEach((button) => {
    ripple(button);
  });
  syncCount();
});

watch(() => [snapshot.value.isReport, snapshot.value.length], () => {
  syncCount();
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
      span.tgico.button-icon(aria-hidden="true") {{ closeIcon }}
    button.btn-icon.danger.selection-container-delete(
      v-else
      type="button"
      :disabled="snapshot.cantDelete"
      @click="onDelete"
    )
      span.tgico.button-icon(aria-hidden="true") {{ deleteIcon }}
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
  .chat-input-plate-side
    template(v-if="!snapshot.isReport")
      button.btn-icon.selection-container-send(
        v-if="snapshot.isScheduled"
        type="button"
        :disabled="snapshot.cantSend"
        @click="onSendNow"
      )
        span.tgico.button-icon(aria-hidden="true") {{ sendIcon }}
      button.btn-icon.selection-container-forward(
        v-else
        type="button"
        :disabled="snapshot.cantForward"
        @click="onForward"
      )
        span.tgico.button-icon(aria-hidden="true") {{ forwardIcon }}
</template>
