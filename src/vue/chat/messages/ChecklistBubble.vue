<script setup vapor>
import {onBeforeUnmount, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import ConfettiCanvas from './ConfettiCanvas.vue';
import ChecklistItem from './ChecklistItem.vue';
import MessageEntityText from './MessageEntityText.vue';
import styles from '@components/chat/bubbles/checklist.module.scss';
import {createChecklistController} from '@components/chat/bubbles/checklistController';

const props = defineProps({
  actions: {type: Object, required: true},
  avatarControllerFactory: {type: Function, default: undefined},
  messageController: {type: Object, required: true},
  middleware: {type: Function, required: true},
  out: Boolean,
  peerId: {type: Number, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const controller = createChecklistController(props);
const snapshot = ref(controller.getSnapshot());
const confetti = ref();
const unsubscribe = controller.subscribe(value => snapshot.value = value);
const unsubscribeLanguage = i18n.subscribe(() => languageVersion.value++, lifecycle);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

watch(() => snapshot.value.isFullyCompleted, (completed, previous) => {
  if(completed && !previous) {
    confetti.value?.create({count: 50, mode: 'poppers', size: 4, speedScale: 0.6});
  }
});
onBeforeUnmount(() => {
  unsubscribe();
  unsubscribeLanguage();
  lifecycle.dispose();
  controller.dispose();
});
</script>

<template lang="pug">
div(:class="styles.wrap" data-testid="checklist-bubble")
  ConfettiCanvas(ref="confetti" :class="styles.confetti")
  div(:class="styles.title")
    MessageEntityText(:value="snapshot.checklist.todo.title")
  div(:class="styles.subtitle") {{ t(snapshot.isGroupChecklist ? 'GroupChecklist' : 'Checklist') }}
  div(:class="styles.list")
    ChecklistItem(
      v-for="item in snapshot.checklist.todo.list"
      :key="item.id"
      :completion="snapshot.completionsById[item.id]"
      :avatar-controller-factory="avatarControllerFactory"
      :group="snapshot.isGroupChecklist"
      :item="item"
      :middleware="middleware"
      :readonly="snapshot.isReadonly"
      @toggle="controller.toggleTask"
    )
  div(:class="styles.completed" data-testid="checklist-completed") {{ t('ChecklistCompleted', [String(snapshot.checklist.completions?.length || 0), String(snapshot.checklist.todo.list.length)]) }}
</template>
