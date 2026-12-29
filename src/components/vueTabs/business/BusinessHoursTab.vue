<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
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
import styles from '@components/vueTabs/business/businessTabs.module.scss';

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
div(:class="styles.tabRoot" data-testid="business-hours-tab")
  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionHeader") {{ t('BusinessHoursProfile') }}
          div(:class="styles.sectionBody")
            label(:class="styles.toggleRow")
              span(:class="styles.toggleLabel") Show business hours on profile
              input(
                type="checkbox"
                :checked="enabled"
                data-testid="business-hours-enabled"
                @change="enabled = $event.target.checked"
              )

            div(:class="styles.fieldGroup")
              label(:class="styles.label" for="business-hours-timezone") Timezone
              select#business-hours-timezone(
                :class="styles.select"
                :value="timezoneId"
                :disabled="!enabled"
                data-testid="business-hours-timezone"
                @change="timezoneId = $event.target.value"
              )
                option(v-for="tz in timezoneOptions" :key="tz" :value="tz") {{ tz }}

            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.secondaryBtn"
                data-testid="business-hours-preset-weekdays"
                @click="applyWeekdaysPreset"
              ) Mon–Fri 09:00–17:00
              button(
                type="button"
                :class="styles.secondaryBtn"
                data-testid="business-hours-preset-247"
                @click="applyAlwaysOpenPreset"
              ) {{ t('BusinessHoursProfileFullOpen') }}

  .sidebar-left-section-container(v-if="enabled" data-testid="business-hours-days")
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionBody")
            div(
              v-for="day in days"
              :key="day.key"
              :class="styles.dayCard"
              :data-testid="'business-hours-day-' + day.key"
            )
              div(:class="styles.dayHeader")
                label(:class="styles.fieldRow")
                  input(
                    type="checkbox"
                    :checked="day.enabled"
                    :data-testid="'business-hours-toggle-' + day.key"
                    @change="toggleDay(day.dayIndex, $event.target.checked)"
                  )
                  span(:class="styles.dayLabel") {{ day.label }}
                span(:class="styles.dayStatus") {{ day.enabled ? t('BusinessHoursProfileNowOpen') : t('BusinessHoursProfileNowClosed') }}

              div(v-if="day.enabled" :class="styles.intervalsList")
                div(
                  v-for="(interval, idx) in day.intervals"
                  :key="idx"
                  :class="styles.intervalRow"
                )
                  input(
                    type="time"
                    :class="styles.timeInput"
                    :value="interval.start"
                    :data-testid="'business-hours-start-' + day.key + '-' + idx"
                    @input="updateInterval(day.dayIndex, idx, 'start', $event.target.value)"
                  )
                  span(:class="styles.intervalSep") –
                  input(
                    type="time"
                    :class="styles.timeInput"
                    :value="interval.end"
                    :data-testid="'business-hours-end-' + day.key + '-' + idx"
                    @input="updateInterval(day.dayIndex, idx, 'end', $event.target.value)"
                  )
                  button(
                    v-if="day.intervals.length > 1"
                    type="button"
                    :class="[styles.iconBtn, styles.iconBtnDanger]"
                    :aria-label="t('Delete')"
                    @click="removeInterval(day.dayIndex, idx)"
                  )
                    span.tgico {{ getIconContent('delete') }}
                div(:class="styles.actionsRow")
                  button(
                    type="button"
                    :class="styles.secondaryBtn"
                    :data-testid="'business-hours-add-interval-' + day.key"
                    @click="addInterval(day.dayIndex)"
                  )
                    span.tgico {{ getIconContent('plus') }}
                    | {{ t('Add') }}

  .sidebar-left-section-container
    .sidebar-left
      .sidebar-left-section
        .sidebar-left-section-content
          div(:class="styles.sectionBody")
            div(v-if="savedNotice" :class="styles.statusMessage" data-testid="business-hours-saved") {{ t('Saved') }}
            div(:class="styles.actionsRow")
              button(
                type="button"
                :class="styles.primaryBtn"
                :disabled="saving"
                data-testid="business-hours-save"
                @click="saveHours"
              ) {{ t('Save') }}
              button(
                v-if="enabled"
                type="button"
                :class="styles.dangerBtn"
                :disabled="saving"
                data-testid="business-hours-clear"
                @click="clearHours"
              ) {{ t('Clear') }}
</template>
