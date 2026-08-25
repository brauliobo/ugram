<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getDaysPerMonthForYear, getMonths, numberOfDaysEachMonth} from '@helpers/date';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from './birthdayPopup.module.scss';

const MIN_YEAR = 1900;
const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const initialDate = computed(() => props.popupProps.initialDate || {});
const day = ref(initialDate.value.day ? String(initialDate.value.day) : '');
const month = ref(initialDate.value.month || '');
const year = ref(initialDate.value.year ? String(initialDate.value.year) : '');
const saving = ref(false);
const today = new Date();
const months = getMonths();
const titleKey = computed(() => props.popupProps.suggestForPeer ? 'BirthdayPopup.TitleForPeer' : 'BirthdayPopup.Title');
const isContactsOnly = computed(() => props.popupProps.isContactsOnly);
const daysInMonth = computed(() => {
  const numericYear = Number(year.value);
  const days = numericYear ? getDaysPerMonthForYear(numericYear) : numberOfDaysEachMonth;
  return month.value ? days[Number(month.value) - 1] : 31;
});
const canSave = computed(() => !!day.value && !!month.value && !saving.value);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function clampDay() {
  const value = Number(day.value.replace(/\D/g, ''));
  const max = daysInMonth.value;
  day.value = value ? String(Math.min(Math.max(value, 1), max)) : '';
}

function clampYear() {
  const clean = year.value.replace(/\D/g, '').slice(0, 4);
  if(clean.length < 4) {
    year.value = clean;
    return;
  }
  year.value = String(Math.min(Math.max(Number(clean), MIN_YEAR), today.getFullYear()));
  if(Number(year.value) === today.getFullYear() && Number(month.value) > today.getMonth() + 1) month.value = String(today.getMonth() + 1);
  clampDay();
}

function clearIncompleteYear() {
  if(year.value.length !== 4) year.value = '';
}

function changeMonth(value) {
  month.value = value;
  if(Number(year.value) === today.getFullYear() && Number(value) === today.getMonth() + 1) clampDay();
}

function openPrivacy() {
  props.popupProps.onPrivacy?.();
  props.controller.requestClose();
}

async function save(remove = false) {
  if(!remove && !canSave.value) return;
  saving.value = true;
  try {
    const result = remove ? null : {_: 'birthday', day: Number(day.value), month: Number(month.value), year: Number(year.value) || undefined};
    const accepted = await props.popupProps.onSave?.(result);
    if(accepted !== false) props.controller.hide();
  } finally {
    saving.value = false;
  }
}

function hideYear() {
  year.value = '';
}

onMounted(() => {
  clampDay();
  document.querySelector('[data-testid="birthday-popup-day"]')?.focus();
});

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
const nextIcon = getIconContent('next');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="birthday-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.illustration" aria-hidden="true") 🎂
  h2(:class="styles.title") {{ t(titleKey, props.popupProps.suggestForPeer ? [props.popupProps.peerTitle] : undefined) }}
  form(:class="styles.form" @submit.prevent="save(false)")
    div(:class="styles.datePicker")
      label(:class="styles.field")
        span {{ t('BirthdayPopup.Day') }}
        input(data-testid="birthday-popup-day" v-model="day" inputmode="numeric" maxlength="2" @input="clampDay")
      label(:class="styles.field")
        span {{ t('BirthdayPopup.Month') }}
        select(v-model="month" data-testid="birthday-popup-month" @change="changeMonth(month)")
          option(value="") {{ t('BirthdayPopup.Month') }}
          option(v-for="(name, index) in months" :key="name" :value="index + 1") {{ name }}
      label(:class="styles.field")
        span {{ t('BirthdayPopup.Year') }}
        input(v-model="year" inputmode="numeric" maxlength="4" @input="clampYear" @blur="clearIncompleteYear")
    p(v-if="!props.popupProps.suggestForPeer" :class="styles.privacy")
      span {{ t(isContactsOnly ? 'BirthdayPopup.OnlyContacts' : 'BirthdayPopup.Choose') }}
      button(type="button" :class="styles.privacyLink" @click="openPrivacy")
        span {{ t(isContactsOnly ? 'BirthdayPopup.OnlyContactsLink' : 'BirthdayPopup.ChooseLink') }}
        span.tgico(aria-hidden="true") {{ nextIcon }}
    footer(:class="styles.footer")
      button(v-if="props.popupProps.fromSuggestion && initialDate.year" type="button" class="btn-secondary" @click="hideYear") {{ t('BirthdayPopup.HideYear') }}
      button(v-if="props.popupProps.fromProfile && props.popupProps.initialDate" type="button" class="btn-secondary" :disabled="saving" @click="save(true)") {{ t('BirthdayPopup.Remove') }}
      button.btn-primary(type="submit" :disabled="!canSave") {{ t(props.popupProps.fromSuggestion ? 'BirthdayPopup.SaveFromSuggestion' : props.popupProps.suggestForPeer ? 'BirthdayPopup.Suggest' : 'Save') }}
</template>
