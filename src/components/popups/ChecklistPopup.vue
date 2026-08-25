<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './checklistPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const title = ref(props.popupProps.title || '');
const tasks = ref((props.popupProps.tasks || []).map((task) => ({...task})));
const allowOthersToMarkAsDone = ref(!!props.popupProps.allowOthersToMarkAsDone);
const allowOthersToAddTasks = ref(!!props.popupProps.allowOthersToAddTasks);
const closeIcon = getIconContent('close');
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
  document.querySelector(index >= 0 ? `[data-checklist-task="${index}"]` : '[data-checklist-title]')?.focus();
});

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="checklist-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
    h2 {{ t(props.popupProps.titleKey) }}
  form(:class="styles.form" @submit.prevent="submit")
    label(v-if="!props.popupProps.appending" :class="styles.field")
      span {{ t('NewChecklist.TitlePlaceholder') }}
      input(v-model="title" data-checklist-title maxlength="255" autocomplete="off")
    div(:class="styles.tasks")
      label(v-for="(task, index) in tasks" :key="task.id" :class="styles.task")
        input(v-model="task.title" :data-checklist-task="index" maxlength="255" autocomplete="off")
        button.btn-icon(type="button" :aria-label="t('Delete')" @click="removeTask(index)") ×
    button.btn-secondary(type="button" :disabled="tasks.length >= (props.popupProps.maxItems || 10)" @click="addTask") + {{ t('NewChecklist.AddTask') }}
    label(v-if="!props.popupProps.appending" :class="styles.checkbox")
      input(v-model="allowOthersToMarkAsDone" type="checkbox")
      span {{ t('NewChecklist.AllowOthersToMarkAsDone') }}
    label(v-if="!props.popupProps.appending" :class="styles.checkbox")
      input(v-model="allowOthersToAddTasks" type="checkbox")
      span {{ t('NewChecklist.AllowOthersToAddTasks') }}
    footer(:class="styles.footer")
      button.btn-secondary(type="button" @click="props.popupProps.onCancel()") {{ t('Cancel') }}
      button.btn-primary(type="submit" :disabled="!canSubmit") {{ t(props.popupProps.confirmKey) }}
</template>
