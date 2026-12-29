<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getDaysPerMonthForYear, getMonths, numberOfDaysEachMonth} from '@helpers/date';
import {createI18nAdapter} from '@/vue/adapters';
import DsButton from '@/vue/common/DsButton.vue';
import DsGrid from '@/vue/common/DsGrid.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';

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
const monthOptions = computed(() => months.map((name, index) => ({value: index + 1, label: name})));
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
</script>

<template lang="pug">
DsPopupLayout.birthday-popup(gap="md" data-testid="birthday-popup-content")
  template(#header="")
    DsStack(direction="row" justify="end")
      button.btn-icon.birthday-close(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
        DsIcon(name="close" size="lg")
  .birthday-illustration(aria-hidden="true") 🎂
  h2.birthday-title {{ t(titleKey, props.popupProps.suggestForPeer ? [props.popupProps.peerTitle] : undefined) }}
  form.birthday-form(@submit.prevent="save(false)")
    DsGrid.birthday-date-picker(columns=".8fr 1.4fr 1fr" gap="md")
      label.birthday-field
        span {{ t('BirthdayPopup.Day') }}
        input(data-testid="birthday-popup-day" v-model="day" inputmode="numeric" maxlength="2" @input="clampDay")
      label.birthday-field
        span {{ t('BirthdayPopup.Month') }}
        StandardSelect(
          select-test-id="birthday-popup-month"
          :model-value="month"
          :options="monthOptions"
          :placeholder="t('BirthdayPopup.Month')"
          :aria-label="t('BirthdayPopup.Month')"
          full-width
          @update:model-value="changeMonth"
        )
      label.birthday-field
        span {{ t('BirthdayPopup.Year') }}
        input(v-model="year" inputmode="numeric" maxlength="4" @input="clampYear" @blur="clearIncompleteYear")
    p.birthday-privacy(v-if="!props.popupProps.suggestForPeer")
      span {{ t(isContactsOnly ? 'BirthdayPopup.OnlyContacts' : 'BirthdayPopup.Choose') }}
      DsButton.birthday-privacy-link(variant="ghost" size="sm" @click="openPrivacy")
        span {{ t(isContactsOnly ? 'BirthdayPopup.OnlyContactsLink' : 'BirthdayPopup.ChooseLink') }}
        DsIcon(name="next" size="sm")
    DsStack.birthday-footer(direction="row" justify="end" gap="md" wrap)
      DsButton(v-if="props.popupProps.fromSuggestion && initialDate.year" variant="secondary" @click="hideYear") {{ t('BirthdayPopup.HideYear') }}
      DsButton(v-if="props.popupProps.fromProfile && props.popupProps.initialDate" variant="secondary" :disabled="saving" @click="save(true)") {{ t('BirthdayPopup.Remove') }}
      DsButton(variant="primary" type="submit" :disabled="!canSave") {{ t(props.popupProps.fromSuggestion ? 'BirthdayPopup.SaveFromSuggestion' : props.popupProps.suggestForPeer ? 'BirthdayPopup.Suggest' : 'Save') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;

.birthday-popup {
  width: min(var(--ds-size-512), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  max-height: calc(100vh - var(--ds-space-8));
  padding: var(--ds-space-5);
}

.birthday-close {
  width: var(--ds-space-10);
  height: var(--ds-space-10);
}

.birthday-illustration {
  display: grid;
  place-items: center;
  min-height: var(--ds-size-120);
  font-size: var(--ds-text-5xl);
}

.birthday-title {
  margin: 0;
  text-align: center;
}

.birthday-form {
  display: grid;
  gap: var(--ds-space-4);
  margin-top: var(--ds-space-2);
}

.birthday-field {
  display: grid;
  gap: var(--ds-space-1-5);
  min-width: 0;
}

.birthday-field span {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.birthday-field input {
  width: 100%;
  min-height: var(--ds-space-12);
  padding: var(--ds-space-3);
  border: var(--ds-border-width-hairline) solid var(--border-color, var(--ds-gray-35));
  border-radius: var(--ds-radius-lg);
  background: var(--secondary-bg-color);
  color: var(--text-color);
  font: inherit;
  box-sizing: border-box;
}

.birthday-privacy {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--ds-space-1-5);
  margin: 0;
  color: var(--secondary-text-color);
  text-align: center;
}

.birthday-privacy-link {
  min-height: auto;
  padding: var(--ds-space-0-5) var(--ds-space-1);
}

@media (max-width: bp.$mobile-sm) {
  .birthday-date-picker {
    grid-template-columns: 1fr 1fr !important;
  }

  .birthday-field:last-child {
    grid-column: 1 / -1;
  }
}
</style>
