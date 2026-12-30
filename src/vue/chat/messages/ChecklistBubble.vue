<script setup>
import {onBeforeUnmount, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import ConfettiCanvas from './ConfettiCanvas.vue';
import ChecklistItem from './ChecklistItem.vue';
import MessageEntityText from './MessageEntityText.vue';
import {createChecklistController} from '@components/chat/bubbles/checklistController';
import DsStack from '@/vue/common/DsStack.vue';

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
const unsubscribe = controller.subscribe((value) => snapshot.value = value);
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
DsStack.checklist-bubble(direction="column" gap="none" data-testid="checklist-bubble")
  ConfettiCanvas.checklist-bubble__confetti(ref="confetti")
  .checklist-bubble__title
    MessageEntityText(:value="snapshot.checklist.todo.title")
  .checklist-bubble__subtitle {{ t(snapshot.isGroupChecklist ? 'GroupChecklist' : 'Checklist') }}
  DsStack.checklist-bubble__list(direction="column" gap="none")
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
  .checklist-bubble__completed(data-testid="checklist-completed") {{ t('ChecklistCompleted', [String(snapshot.checklist.completions?.length || 0), String(snapshot.checklist.todo.list.length)]) }}
</template>

<style scoped>
.checklist-bubble {
  min-width: var(--ds-size-200);
}

.checklist-bubble__title {
  font-size: var(--type-body-size);
  line-height: var(--type-body-leading);
  font-weight: var(--font-weight-bold);
  color: var(--primary-text-color);
}

.checklist-bubble__subtitle {
  margin-top: var(--ds-space-0-5);
  font-size: var(--type-caption-size);
  line-height: var(--ds-leading-none);
  color: var(--secondary-text-color);
}

.checklist-bubble__list {
  margin-top: var(--ds-space-0-5);
}

.checklist-bubble__completed {
  font-size: var(--type-caption-size);
  line-height: var(--ds-leading-none);
  color: var(--secondary-text-color);
  text-align: center;
  margin-top: var(--ds-space-3);
  margin-bottom: var(--ds-space-2);
}

.checklist-bubble__confetti {
  margin: calc(var(--ds-space-0-5) * -1) calc(var(--ds-space-2) * -1) calc(var(--ds-space-1) * -1);
  width: calc(100% + var(--ds-space-4));
  height: calc(100% + var(--ds-space-1-75));
}
</style>
