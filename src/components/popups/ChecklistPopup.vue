<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsTextField from '@/vue/common/DsTextField.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const title = ref(props.popupProps.title || '');
const tasks = ref((props.popupProps.tasks || []).map((task) => ({...task})));
const allowOthersToMarkAsDone = ref(!!props.popupProps.allowOthersToMarkAsDone);
const allowOthersToAddTasks = ref(!!props.popupProps.allowOthersToAddTasks);
const canSubmit = computed(() => {
  const visibleTasks = tasks.value.filter((task) => !props.popupProps.appending || !task.existing);
  return (!!props.popupProps.appending || !!title.value.trim()) && visibleTasks.length > 0 && visibleTasks.every((task) => task.title.trim().length > 0 && task.title.length <= (props.popupProps.itemLengthMax || 255));
});

function t(key) {
  languageVersion.value;
  return i18n.t(key);
}

function addTask() {
  if(tasks.value.length >= (props.popupProps.maxItems || 10)) return;
  tasks.value.push({id: tasks.value.length ? tasks.value.at(-1).id + 1 : 0, title: '', existing: false});
}

function removeTask(index) {
  tasks.value.splice(index, 1);
}

function submit() {
  if(!canSubmit.value) return;
  props.popupProps.onSubmit({
    title: title.value,
    tasks: tasks.value,
    allowOthersToMarkAsDone: allowOthersToMarkAsDone.value,
    allowOthersToAddTasks: allowOthersToAddTasks.value
  });
}

onMounted(() => {
  const focusId = props.popupProps.focusItemId;
  const index = tasks.value.findIndex((task) => task.id === focusId);
  document.querySelector(index >= 0 ? `[data-testid="checklist-task-${index}"]` : '[data-testid="checklist-title"]')?.focus();
});

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
DsPopupLayout.checklist-popup(gap="sm" data-testid="checklist-popup-content")
  template(#header="")
    DsStack.checklist-header(direction="row" align="center" gap="md")
      DsButton(variant="subtle" size="md" icon="close" icon-only :aria-label="t('Close')" @click="props.controller.requestClose()")
      h2.checklist-title {{ t(props.popupProps.titleKey) }}
  form.checklist-form(@submit.prevent="submit")
    DsTextField.checklist-field(
      v-if="!props.popupProps.appending"
      v-model="title"
      :label="t('NewChecklist.TitlePlaceholder')"
      input-test-id="checklist-title"
      maxlength="255"
      autocomplete="off"
    )
    DsStack(gap="sm")
      .checklist-task(v-for="(task, index) in tasks" :key="task.id")
        DsTextField.checklist-task-input(
          v-model="task.title"
          :input-test-id="`checklist-task-${index}`"
          maxlength="255"
          autocomplete="off"
        )
        DsButton(variant="subtle" size="sm" icon="close" icon-only :aria-label="t('Delete')" @click="removeTask(index)")
    DsButton(
      variant="secondary"
      icon="plus"
      :disabled="tasks.length >= (props.popupProps.maxItems || 10)"
      @click="addTask"
    ) {{ t('NewChecklist.AddTask') }}
    StandardCheckbox(
      v-if="!props.popupProps.appending"
      v-model="allowOthersToMarkAsDone"
      :label="t('NewChecklist.AllowOthersToMarkAsDone')"
    )
    StandardCheckbox(
      v-if="!props.popupProps.appending"
      v-model="allowOthersToAddTasks"
      :label="t('NewChecklist.AllowOthersToAddTasks')"
    )
    DsStack.checklist-footer(direction="row" justify="end" gap="md")
      DsButton(variant="secondary" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
      DsButton(variant="primary" type="submit" :disabled="!canSubmit") {{ t(props.popupProps.confirmKey) }}
</template>

<style scoped>
.checklist-popup {
  width: min(var(--ds-size-480), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color, var(--ds-viewer-surface-panel));
  color: var(--text-color, var(--ds-color-white));
  overflow: hidden;
}

.checklist-header {
  padding: var(--ds-space-4) var(--ds-space-5);
  border-bottom: var(--ds-border-width-hairline) solid var(--ds-white-08);
}

.checklist-title {
  margin: 0;
  font-size: var(--ds-text-2xl);
}

.checklist-form {
  display: grid;
  gap: var(--ds-space-4);
  padding: var(--ds-space-5);
}

.checklist-task {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
}

.checklist-task-input {
  flex: 1;
}

.checklist-footer {
  padding-top: var(--ds-space-1);
}
</style>
