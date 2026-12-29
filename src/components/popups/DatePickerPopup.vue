<script setup>
import {computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, toRaw, watch} from 'vue';
import {getIconContent} from '@components/icon';
import DatePickerMediaThumb from '@components/popups/DatePickerMediaThumb.vue';
import {
  buildCalendarMonths,
  dateKey,
  monthKey,
  orderDateRange,
  updateDateRange
} from '@components/popups/popupBatch2Model';
import {formatTime, earliestSelectableMinuteMs} from '@helpers/date';
import {createAdapterLifecycle, createI18nAdapter, toPlainText} from '@/vue/adapters';
import {wrapReplyMedia} from '@components/chat/replyContainer';
import StandardSelect from '@/vue/common/StandardSelect.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const options = props.popupProps.options;
const selectedDate = ref(new Date(options.initDate));
const selectedRange = reactive({start: undefined, end: undefined});
const multiSelect = ref(!!options.multiSelect);
const hours = ref(String(options.initDate.getHours()).padStart(2, '0'));
const minutes = ref(String(options.initDate.getMinutes()).padStart(2, '0'));
const scroll = shallowRef();
const scrollTop = ref(0);
const viewportHeight = ref(312);
const mediaByDay = shallowRef(new Map());
const requestedMonths = new Set();
const now = ref(Date.now());
const snapshot = shallowRef(props.controller.getSnapshot());
const silent = ref(!!options.silent?.initial);
const repeat = ref(options.repeat?.initial || 0);
let clock;
let unsubscribePopup;

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function locale() {
  languageVersion.value;
  return i18n.getSnapshot().languageCode || 'en';
}

function formatDate(date, format) {
  return new Intl.DateTimeFormat(locale(), format).format(date);
}

const months = buildCalendarMonths(options.minDate, options.maxDate).map((month) => {
  const rows = month.days.length / 7;
  return {...month, height: 80 + rows * 40 + Math.max(0, rows - 1) * 4};
});
let offset = 0;
for(const month of months) {
  month.offset = offset;
  offset += month.height;
}
const totalHeight = offset;
const initialIndex = Math.max(0, months.findIndex((month) => month.key === monthKey(options.initDate)));
const visibleMonths = computed(() => months.filter((month) =>
  month.offset + month.height >= scrollTop.value - 200 &&
  month.offset <= scrollTop.value + viewportHeight.value + 200
));
const currentMonth = computed(() => {
  const probe = scrollTop.value + viewportHeight.value / 2;
  return months.find((month) => month.offset + month.height > probe) || months.at(-1);
});
const currentIndex = computed(() => months.indexOf(currentMonth.value));
const rangeCount = computed(() => selectedRange.start ? orderDateRange(selectedRange.start, selectedRange.end).count : 0);
const title = computed(() => multiSelect.value && rangeCount.value ?
  t('Calendar.SelectedDays', [rangeCount.value]) :
  formatDate(currentMonth.value?.date || options.initDate, {month: 'long', year: 'numeric'}));
const isRtl = computed(() => snapshot.value.rtl ?? i18n.getSnapshot().isRTL);
const weekdays = computed(() => {
  const monday = new Date(2024, 0, 1);
  return Array.from({length: 7}, (_, index) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + index);
    return formatDate(date, {weekday: 'narrow'});
  });
});
const effectiveMinTime = computed(() => options.minTimeDate ?
  new Date(earliestSelectableMinuteMs(options.minTimeDate.getTime(), now.value)) : new Date(now.value));
const selectedTimestamp = computed(() => {
  const date = new Date(selectedDate.value);
  if(options.withTime) date.setHours(+hours.value || 0, +minutes.value || 0, 0, 0);
  return date;
});
const confirmDisabled = computed(() => {
  if(multiSelect.value) return options.onPickRange ? !selectedRange.end : !selectedRange.start;
  if(!options.minTimeDate) return false;
  return selectedTimestamp.value.getTime() < effectiveMinTime.value.getTime();
});
const confirmLabel = computed(() => {
  if(multiSelect.value && options.multiSelectAction) return t(options.multiSelectAction.langKey);
  if(options.btnConfirmLangKey) return t(options.btnConfirmLangKey);
  if(multiSelect.value && rangeCount.value) return t('Calendar.SelectedDays', [rangeCount.value]);
  if(!options.withTime) return t('JumpToDate');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(selectedTimestamp.value);
  day.setHours(0, 0, 0, 0);
  const time = formatDate(selectedTimestamp.value, {hour: '2-digit', minute: '2-digit'});
  if(day.getTime() === today.getTime()) return t(options.sendTodayLangKey || 'Schedule.SendToday', [time]);
  const date = formatDate(selectedTimestamp.value, {
    day: 'numeric',
    month: 'short',
    year: day.getFullYear() === today.getFullYear() ? undefined : 'numeric'
  });
  return t(options.sendDateLangKey || 'Schedule.SendDate', [date, time]);
});
const minCaptionVisible = computed(() => !options.minTimeDate ||
  dateKey(selectedTimestamp.value) === dateKey(effectiveMinTime.value));
const repeatOptions = computed(() => (options.repeat?.items || []).map((item) => ({
  value: item.value,
  label: t(item.langKey)
})));

function normalizeTime(value, max) {
  const digits = value.replace(/\D/g, '').slice(0, 2);
  if(!digits) return '';
  return String(Math.min(+digits, max)).padStart(digits.length === 1 ? 1 : 2, '0');
}

function selectDay(day) {
  if(day.disabled) return;
  selectedDate.value = new Date(day.date);
  if(multiSelect.value) Object.assign(selectedRange, updateDateRange(selectedRange, day.date));
}

function isSelected(day) {
  if(!multiSelect.value) return dateKey(day.date) === dateKey(selectedDate.value);
  return dateKey(day.date) === (selectedRange.start && dateKey(selectedRange.start)) ||
    dateKey(day.date) === (selectedRange.end && dateKey(selectedRange.end));
}

function isInRange(day) {
  if(!multiSelect.value || !selectedRange.start) return false;
  const end = selectedRange.end || selectedRange.start;
  return day.date >= selectedRange.start && day.date <= end;
}

function rangeClasses(day, index, days) {
  if(!isInRange(day)) return {};
  const previous = days[index - 1];
  const next = days[index + 1];
  const start = selectedRange.start && dateKey(day.date) === dateKey(selectedRange.start);
  const end = selectedRange.end && dateKey(day.date) === dateKey(selectedRange.end);
  const previousInRange = previous && isInRange(previous);
  const nextInRange = next && isInRange(next);
  return {
    'range-edge-left': isRtl.value ? index % 7 === 6 || !nextInRange : index % 7 === 0 || !previousInRange,
    'range-edge-right': isRtl.value ? index % 7 === 0 || !previousInRange : index % 7 === 6 || !nextInRange,
    'range-start': start,
    'range-end': end
  };
}

function toggleMultiSelect() {
  multiSelect.value = !multiSelect.value;
  selectedRange.start = undefined;
  selectedRange.end = undefined;
}

function toggleSilent() {
  silent.value = !silent.value;
  options.silent?.onChange(silent.value);
}

function openRepeat() {
  return options.repeat?.onOpen?.() !== false;
}

function updateRepeat(value) {
  repeat.value = +value;
  options.repeat?.onChange(repeat.value);
}

function navigate(delta) {
  const next = months[currentIndex.value + delta];
  if(next) scroll.value?.scrollTo({behavior: 'smooth', top: next.offset});
}

function handleKeydown(event) {
  if(event.key === 'Escape' && multiSelect.value) {
    event.preventDefault();
    event.stopPropagation();
    toggleMultiSelect();
  } else if(['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key)) {
    event.preventDefault();
    navigate(-1);
  } else if(['ArrowRight', 'ArrowDown', 'PageDown'].includes(event.key)) {
    event.preventDefault();
    navigate(1);
  } else if(event.key === 'Home') {
    event.preventDefault();
    scroll.value?.scrollTo({top: 0});
  } else if(event.key === 'End') {
    event.preventDefault();
    scroll.value?.scrollTo({top: totalHeight});
  }
}

async function confirm() {
  if(confirmDisabled.value) return;
  props.controller.setLoading(true);
  try {
    let result;
    if(multiSelect.value) {
      const range = orderDateRange(selectedRange.start, selectedRange.end);
      if(options.multiSelectAction) result = await options.multiSelectAction.callback(range.from, range.to);
      else if(options.onPickRange) result = await options.onPickRange(range.from, range.to);
      else result = await options.onPick(range.from);
    } else result = await options.onPick(Math.floor(selectedTimestamp.value.getTime() / 1000));
    if(result !== false) props.controller.hide();
  } catch(error) {
    props.controller.setError(error);
  } finally {
    if(!props.controller.destroyed) props.controller.setLoading(false);
  }
}

function chooseDanger() {
  options.onPick(undefined);
  props.controller.hide();
}

async function runFooterAction(action) {
  props.controller.setLoading(true);
  try {
    const result = await action.callback();
    if(result !== false) props.controller.hide();
  } catch(error) {
    props.controller.setError(error);
  } finally {
    if(!props.controller.destroyed) props.controller.setLoading(false);
  }
}

async function fetchMonthMedia(month) {
  if(!options.peerId || requestedMonths.has(month.key)) return;
  requestedMonths.add(month.key);
  const lastDay = new Date(month.date);
  lastDay.setMonth(lastDay.getMonth() + 1, 0);
  lastDay.setHours(23, 59, 59, 999);
  try {
    const result = await props.controller.managers.appMessagesManager.getSearchResultsCalendar({
      filter: {_: options.mediaFilter || 'inputMessagesFilterPhotoVideo'},
      offsetDate: Math.floor(lastDay.getTime() / 1000),
      peerId: options.peerId,
      threadId: options.threadId
    });
    const next = new Map(mediaByDay.value);
    for(const message of result.messages || []) {
      if(message._ === 'message' && message.media && !next.has(dateKey(new Date(message.date * 1000)))) {
        next.set(dateKey(new Date(message.date * 1000)), message);
      }
    }
    mediaByDay.value = next;
  } catch(error) {
    requestedMonths.delete(month.key);
  }
}

function renderMedia(message) {
  const rawMessage = toRaw(message);
  return (element) => {
    if(props.controller.middleware()) {
      wrapReplyMedia({
        mediaEl: element,
        message: rawMessage,
        middleware: props.controller.middleware,
        size: 40
      });
    }
  };
}

watch(visibleMonths, (visible) => visible.forEach(fetchMonthMedia), {immediate: true});
i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  unsubscribePopup = props.controller.subscribe((value) => snapshot.value = value);
  viewportHeight.value = scroll.value?.clientHeight || viewportHeight.value;
  scroll.value.scrollTop = months[initialIndex]?.offset || 0;
  scrollTop.value = scroll.value.scrollTop;
  if(options.minTimeDate) clock = window.setInterval(() => now.value = Date.now(), 1000);
});
onBeforeUnmount(() => {
  unsubscribePopup?.();
  lifecycle.dispose();
  window.clearInterval(clock);
});
</script>

<template lang="pug">
.date-picker-native-layout(:class="{'is-rtl': isRtl}" @keydown="handleKeydown")
  .popup-header
    button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="controller.requestClose()")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    h2.popup-title.date-picker-month-title(:id="`${snapshot.testId}-title`") {{ title }}
    .date-picker-controls
      button.date-picker-silent.btn-icon.primary(
        v-if="options.silent"
        type="button"
        :aria-label="options.silent.label"
        :aria-pressed="silent"
        @click="toggleSilent"
      )
        span.tgico(aria-hidden="true") {{ getIconContent(silent ? 'mute' : 'unmute') }}
      button.date-picker-multiselect.btn-icon.primary(
        v-if="options.canMultiSelect || options.onPickRange || options.multiSelectAction"
        type="button"
        :class="{'is-active': multiSelect}"
        :aria-pressed="multiSelect"
        :aria-label="t('Calendar.SelectDays')"
        @click="toggleMultiSelect"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('select') }}
      button.date-picker-prev.btn-icon.primary(type="button" :disabled="currentIndex <= 0" :aria-label="t('Previous')" @click="navigate(-1)")
        span.tgico(aria-hidden="true") {{ getIconContent('up') }}
      button.date-picker-next.btn-icon.primary(type="button" :disabled="currentIndex >= months.length - 1" :aria-label="t('Next')" @click="navigate(1)")
        span.tgico(aria-hidden="true") {{ getIconContent('down') }}
  .date-picker-scrollable(ref="scroll" tabindex="0" @scroll="scrollTop = $event.target.scrollTop")
    .date-picker-months(:style="{height: `${totalHeight}px`}")
      section.date-picker-month-section(
        v-for="month in visibleMonths"
        :key="month.key"
        :style="{height: `${month.height}px`, transform: `translateY(${month.offset}px)`}"
      )
        h3.date-picker-month-label {{ formatDate(month.date, {month: 'long', year: 'numeric'}) }}
        .date-picker-weekdays(role="row")
          .date-picker-weekday(v-for="weekday in weekdays" :key="weekday" role="columnheader") {{ weekday }}
        .date-picker-month-grid(role="grid")
          template(v-for="(day, index) in month.days" :key="day?.key || `${month.key}-${index}`")
            .date-picker-spacer(v-if="!day")
            button.btn-icon.date-picker-month-date(
              v-if="day"
              type="button"
              :class="[{active: isSelected(day), 'in-range': isInRange(day), 'with-media': mediaByDay.has(day.key)}, rangeClasses(day, index, month.days)]"
              :disabled="day.disabled"
              :aria-label="formatDate(day.date, {dateStyle: 'full'})"
              :aria-selected="isSelected(day)"
              @click="selectDay(day)"
            )
              DatePickerMediaThumb(v-if="mediaByDay.has(day.key)" :render="renderMedia(mediaByDay.get(day.key))")
              span.date-picker-day-num {{ day.date.getDate() }}
  .date-picker-time(v-if="options.withTime")
    input(
      aria-label="Hours"
      inputmode="numeric"
      maxlength="2"
      :value="hours"
      @input="hours = normalizeTime($event.target.value, 23)"
    )
    .date-picker-time-delimiter :
    input(
      aria-label="Minutes"
      inputmode="numeric"
      maxlength="2"
      :value="minutes"
      @input="minutes = normalizeTime($event.target.value, 59)"
    )
  .date-picker-min-time(v-if="options.minTimeDate && minCaptionVisible") {{ t(options.minSendDateLangKey || 'SuggestedPosts.PublishingTime.MinSendTime', [toPlainText(formatTime(effectiveMinTime))]) }}
  .date-picker-repeat(v-if="options.repeat")
    span {{ t(options.repeat.labelLangKey) }}
    StandardSelect(
      :model-value="repeat"
      :options="repeatOptions"
      :aria-label="t(options.repeat.labelLangKey)"
      variant="inline"
      compact
      :before-open="openRepeat"
      @change="updateRepeat"
    )
  .popup-native-error(v-if="snapshot.error" role="alert") {{ snapshot.error }}
  .popup-footer.popup-footer-abitlarger
    button.popup-footer-button.btn-primary(
      type="button"
      data-testid="date-picker-confirm"
      :class="options.multiSelectAction?.isDanger && multiSelect ? 'btn-primary-transparent danger' : 'btn-color-primary'"
      :disabled="confirmDisabled || snapshot.loading"
      @click="confirm"
    ) {{ confirmLabel }}
    button.popup-footer-button.btn-transparent.primary(
      v-if="options.btnDangerLangKey"
      type="button"
      @click="chooseDanger"
    ) {{ t(options.btnDangerLangKey) }}
    button.popup-footer-button.btn-transparent.primary(
      v-for="action in options.footerActions || []"
      :key="action.langKey"
      type="button"
      :disabled="snapshot.loading"
      @click="runFooterAction(action)"
    ) {{ t(action.langKey) }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.popup-date-picker-native .popup-container {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-6)));
  max-height: calc(100dvh - var(--ds-space-6));
}

.date-picker-native-layout {
  display: grid;
  min-height: 0;
}

.date-picker-native-layout .popup-header {
  padding-inline: var(--ds-space-4);
}

.date-picker-native-layout .date-picker-scrollable {
  overflow-y: auto;
}

.date-picker-native-layout .date-picker-time input {
  width: var(--ds-size-80);
  height: var(--ds-space-12);
  border: var(--ds-border-input);
  border-radius: var(--ds-radius-lg);
  background: transparent;
  color: var(--primary-text-color);
  text-align: center;
}

.date-picker-min-time {
  min-height: var(--ds-space-6);
  padding: 0 var(--ds-space-4) var(--ds-space-2);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  text-align: center;
}

.date-picker-repeat {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--ds-space-4);
  min-height: var(--ds-space-13);
  margin: 0 var(--ds-space-4) var(--ds-space-2);

  .standard-select {
    max-width: var(--ds-size-192);
  }
}

.date-picker-native-layout .popup-footer {
  display: grid;
  gap: var(--ds-space-2);
  padding: var(--ds-space-2) var(--ds-space-4) var(--ds-space-4);
}

@media (max-width: bp.$mobile-sm) {
  .popup-date-picker-native .popup-container {
    width: min(var(--ds-size-320), calc(100vw - var(--ds-space-6)));
  }
}
</style>
