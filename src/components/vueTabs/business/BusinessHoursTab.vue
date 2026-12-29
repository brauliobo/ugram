<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {toastNew} from '@components/toast';
import rootScope from '@lib/rootScope';
import {
  createAdapterLifecycle,
  createI18nAdapter,
  createManagerAccess
} from '@/vue/adapters';
import {
  createDefaultWeekDays,
  createFullWeekDays,
  daysModelToWorkHours,
  detectLocalTimezone,
  getTimezoneOptions,
  workHoursToDaysModel
} from '@components/vueTabs/business/businessModel';
import DsButton from '@/vue/common/DsButton.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';
import StandardDateTimeInput from '@/vue/common/StandardDateTimeInput.vue';
import StandardSelect from '@/vue/common/StandardSelect.vue';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: false},
  managers: {type: Object, required: false}
});

const managerAccess = props.managers ? undefined : createManagerAccess(props.tab?.managers);
const businessManager = props.managers?.appBusinessManager || managerAccess.get('appBusinessManager');
const profileManager = props.managers?.appProfileManager || managerAccess.get('appProfileManager');

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);

const initialModel = workHoursToDaysModel(props.payload?.workHours);
const enabled = ref(initialModel.enabled);
const timezoneId = ref(initialModel.timezoneId || detectLocalTimezone());
const days = ref(initialModel.days);
const saving = ref(false);
const savedNotice = ref(false);

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

const timezoneOptions = computed(() => getTimezoneOptions(timezoneId.value));

function applyWorkHours(workHours) {
  const model = workHoursToDaysModel(workHours);
  enabled.value = model.enabled;
  timezoneId.value = model.timezoneId;
  days.value = model.days;
}

function toggleDay(dayIndex, isOpen) {
  days.value = days.value.map((day) => {
    if(day.dayIndex !== dayIndex) return day;
    const intervals = day.intervals.length ? day.intervals : [{start: '09:00', end: '17:00'}];
    return {...day, enabled: isOpen, intervals};
  });
}

function updateInterval(dayIndex, intervalIndex, field, value) {
  days.value = days.value.map((day) => {
    if(day.dayIndex !== dayIndex) return day;
    const nextIntervals = day.intervals.map((interval, idx) => (
      idx === intervalIndex ? {...interval, [field]: value} : interval
    ));
    return {...day, intervals: nextIntervals};
  });
}

function addInterval(dayIndex) {
  days.value = days.value.map((day) => {
    if(day.dayIndex !== dayIndex) return day;
    return {
      ...day,
      enabled: true,
      intervals: [...day.intervals, {start: '13:00', end: '18:00'}]
    };
  });
}

function removeInterval(dayIndex, intervalIndex) {
  days.value = days.value.map((day) => {
    if(day.dayIndex !== dayIndex) return day;
    const nextIntervals = day.intervals.filter((_, idx) => idx !== intervalIndex);
    if(!nextIntervals.length) {
      return {...day, enabled: false, intervals: [{start: '09:00', end: '17:00'}]};
    }
    return {...day, intervals: nextIntervals};
  });
}

function applyWeekdaysPreset() {
  enabled.value = true;
  days.value = createDefaultWeekDays();
}

function applyAlwaysOpenPreset() {
  enabled.value = true;
  days.value = createFullWeekDays();
}

async function saveHours() {
  if(!businessManager?.updateBusinessWorkHours || saving.value) return;
  saving.value = true;
  savedNotice.value = false;
  try {
    const payload = daysModelToWorkHours({
      enabled: enabled.value,
      timezoneId: timezoneId.value,
      days: days.value
    });
    await businessManager.updateBusinessWorkHours(payload);
    if(!lifecycle.disposed) {
      savedNotice.value = true;
      toastNew({langPackKey: 'Saved'});
    }
  } finally {
    if(!lifecycle.disposed) {
      saving.value = false;
    }
  }
}

async function clearHours() {
  enabled.value = false;
  await saveHours();
}

i18nAdapter.subscribe(() => {
  languageVersion.value += 1;
}, lifecycle);

onMounted(async() => {
  if(props.payload?.workHours || !profileManager?.getProfile) return;
  const myId = rootScope.myId;
  const userId = typeof myId?.toUserId === 'function' ? myId.toUserId() : myId;
  try {
    const full = await profileManager.getProfile(userId);
    if(!lifecycle.disposed && full?.business_work_hours) {
      applyWorkHours(full.business_work_hours);
    }
  } catch{
    // Keep default schedule when profile cannot be loaded.
  }
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.business-hours-tab(gap="md" data-testid="business-hours-tab")
  DsSection(:title="t('BusinessHoursProfile')" variant="card" gap="md")
    StandardCheckbox.business-toggle-row(
      variant="toggle"
      :align-right="true"
      label="Show business hours on profile"
      :checked="enabled"
      input-test-id="business-hours-enabled"
      @change="enabled = $event"
    )

    DsStack(gap="xs")
      label.business-label(for="business-hours-timezone") Timezone
      StandardSelect(
        id="business-hours-timezone"
        select-test-id="business-hours-timezone"
        aria-label="Timezone"
        :model-value="timezoneId"
        :options="timezoneOptions"
        :disabled="!enabled"
        full-width
        @update:model-value="timezoneId = $event"
      )

    DsStack(direction="row" gap="sm" align="center" wrap)
      DsButton(
        variant="secondary"
        size="sm"
        test-id="business-hours-preset-weekdays"
        @click="applyWeekdaysPreset"
      ) Mon–Fri 09:00–17:00
      DsButton(
        variant="secondary"
        size="sm"
        test-id="business-hours-preset-247"
        @click="applyAlwaysOpenPreset"
      ) {{ t('BusinessHoursProfileFullOpen') }}

  DsSection(v-if="enabled" variant="card" gap="md" data-testid="business-hours-days")
    DsSection.business-day-card(
      v-for="day in days"
      :key="day.key"
      variant="subtle"
      gap="sm"
      :data-testid="'business-hours-day-' + day.key"
    )
      DsStack(direction="row" gap="sm" align="center" justify="between")
        StandardCheckbox(
          :checked="day.enabled"
          :input-test-id="'business-hours-toggle-' + day.key"
          :label="day.label"
          @change="toggleDay(day.dayIndex, $event)"
        )
        span.business-day-status {{ day.enabled ? t('BusinessHoursProfileNowOpen') : t('BusinessHoursProfileNowClosed') }}

      DsStack(v-if="day.enabled" gap="xs")
        DsStack(
          v-for="(interval, idx) in day.intervals"
          :key="idx"
          direction="row"
          gap="sm"
          align="center"
          wrap
        )
          StandardDateTimeInput.business-time-input(
            type="time"
            :model-value="interval.start"
            :input-test-id="'business-hours-start-' + day.key + '-' + idx"
            :aria-label="day.label + ' start'"
            @update:model-value="updateInterval(day.dayIndex, idx, 'start', $event)"
          )
          span.business-interval-sep –
          StandardDateTimeInput.business-time-input(
            type="time"
            :model-value="interval.end"
            :input-test-id="'business-hours-end-' + day.key + '-' + idx"
            :aria-label="day.label + ' end'"
            @update:model-value="updateInterval(day.dayIndex, idx, 'end', $event)"
          )
          DsButton(
            v-if="day.intervals.length > 1"
            variant="danger"
            size="sm"
            icon="delete"
            :aria-label="t('Delete')"
            @click="removeInterval(day.dayIndex, idx)"
          )
        DsStack(direction="row" gap="sm" align="center" wrap)
          DsButton(
            variant="secondary"
            size="sm"
            icon="plus"
            :test-id="'business-hours-add-interval-' + day.key"
            @click="addInterval(day.dayIndex)"
          ) {{ t('Add') }}

  DsSection(variant="card" gap="md")
    .business-status-message(v-if="savedNotice" data-testid="business-hours-saved") {{ t('Saved') }}
    DsStack(direction="row" gap="sm" align="center" wrap)
      DsButton(
        variant="primary"
        size="sm"
        :disabled="saving"
        test-id="business-hours-save"
        @click="saveHours"
      ) {{ t('Save') }}
      DsButton(
        v-if="enabled"
        variant="danger"
        size="sm"
        :disabled="saving"
        test-id="business-hours-clear"
        @click="clearHours"
      ) {{ t('Clear') }}
</template>

<style scoped>
.business-hours-tab {
  padding-bottom: var(--ds-space-8);
}

.business-toggle-row {
  padding: var(--ds-space-2) 0;
}

.business-label {
  font-size: var(--ds-text-xs);
  line-height: var(--ds-leading-tight);
  font-weight: var(--ds-weight-medium);
  color: var(--ds-text-secondary);
}

.business-day-card {
  border: var(--ds-border-subtle-line);
}

.business-day-status {
  font-size: var(--ds-text-xs);
  color: var(--ds-text-secondary);
}

.business-time-input {
  width: auto;
  min-width: var(--ds-size-100);
}

.business-interval-sep {
  color: var(--ds-text-secondary);
  font-size: var(--ds-text-sm);
}

.business-status-message {
  padding: var(--ds-space-2) var(--ds-space-3);
  border-radius: var(--ds-radius-md);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
  background: var(--ds-surface-accent-subtle);
  color: var(--ds-accent-telegram);
}
</style>
