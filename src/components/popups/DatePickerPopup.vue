<script setup>
import {computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, toRaw, watch} from 'vue';
import DatePickerMediaThumb from '@components/popups/DatePickerMediaThumb.vue';
import {
  buildCalendarMonths,
  dateKey,
  monthKey,
  orderDateRange,
  updateDateRange
} from '@components/popups/popupBatch2Model';
import {earliestSelectableMinuteMs, formatSystemDateTime, formatTime} from '@helpers/date';
import {createAdapterLifecycle, createI18nAdapter, toPlainText} from '@/vue/adapters';
import {wrapReplyMedia} from '@components/chat/replyContainer';
import Button from '@/vue/common/buttons/Button.vue';
import Select from '@/vue/common/inputs/Select.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import backend from '@backend';
import {SearchFilterKind} from '@backend/model';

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

function formatDate(date, format) {
  return formatSystemDateTime(date, format);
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
  let shouldHide = false;
  try {
    let result;
    if(multiSelect.value) {
      const range = orderDateRange(selectedRange.start, selectedRange.end);
      if(options.multiSelectAction) result = await options.multiSelectAction.callback(range.from, range.to);
      else if(options.onPickRange) result = await options.onPickRange(range.from, range.to);
      else result = await options.onPick(range.from);
    } else result = await options.onPick(Math.floor(selectedTimestamp.value.getTime() / 1000));
    shouldHide = result !== false;
  } catch(error) {
    props.controller.setError(error);
  } finally {
    if(!props.controller.destroyed) props.controller.setLoading(false);
  }
  if(shouldHide) {
    props.controller.hide();
  }
}

function chooseDanger() {
  options.onPick(undefined);
  props.controller.hide();
}

async function runFooterAction(action) {
  props.controller.setLoading(true);
  let shouldHide = false;
  try {
    const result = await action.callback();
    shouldHide = result !== false;
  } catch(error) {
    props.controller.setError(error);
  } finally {
    if(!props.controller.destroyed) props.controller.setLoading(false);
  }
  if(shouldHide) {
    props.controller.hide();
  }
}

async function fetchMonthMedia(month) {
  if(!options.peerId || requestedMonths.has(month.key)) return;
  requestedMonths.add(month.key);
  const lastDay = new Date(month.date);
  lastDay.setMonth(lastDay.getMonth() + 1, 0);
  lastDay.setHours(23, 59, 59, 999);
  try {
    const result = await backend.messages.getSearchCalendar({
      filter: backend.model.input.searchFilter(SearchFilterKind.PHOTO_VIDEO),
      offsetDate: Math.floor(lastDay.getTime() / 1000),
      peerId: options.peerId,
      threadId: options.threadId
    });
    const next = new Map(mediaByDay.value);
    for(const message of result.messages || []) {
      if(backend.model.message.isRegular(message) && message.media && !next.has(dateKey(new Date(message.date * 1000)))) {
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
    Button.popup-close(variant="subtle" size="md" icon="close" icon-size="lg" icon-only :aria-label="t('Close')" @click="controller.requestClose()")
    h2.popup-title.date-picker-month-title(:id="`${snapshot.testId}-title`") {{ title }}
    .date-picker-controls
      Button.date-picker-silent(
        v-if="options.silent"
        variant="ghost"
        size="md"
        :icon="silent ? 'mute' : 'unmute'"
        icon-size="lg"
        icon-only
        :aria-label="options.silent.label"
        :aria-pressed="silent"
        @click="toggleSilent"
      )
      Button.date-picker-multiselect(
        v-if="options.canMultiSelect || options.onPickRange || options.multiSelectAction"
        variant="ghost"
        size="md"
        icon="select"
        icon-size="lg"
        icon-only
        :class="{'is-active': multiSelect}"
        :aria-pressed="multiSelect"
        :aria-label="t('Calendar.SelectDays')"
        @click="toggleMultiSelect"
      )
      Button.date-picker-prev(variant="ghost" size="md" icon="up" icon-size="lg" icon-only :disabled="currentIndex <= 0" :aria-label="t('Previous')" @click="navigate(-1)")
      Button.date-picker-next(variant="ghost" size="md" icon="down" icon-size="lg" icon-only :disabled="currentIndex >= months.length - 1" :aria-label="t('Next')" @click="navigate(1)")
  .date-picker-scrollable(ref="scroll" tabindex="0" @scroll="scrollTop = $event.target.scrollTop")
    .date-picker-months(:style="{height: `${totalHeight}px`}")
      section.date-picker-month-section(
        v-for="month in visibleMonths"
        :key="month.key"
        :style="{height: `${month.height}px`, transform: `translateY(${month.offset}px)`}"
      )
        h3.date-picker-month-label {{ formatDate(month.date, {month: 'long', year: 'numeric'}) }}
        .date-picker-weekdays(role="row")
          .date-picker-weekday(v-for="(weekday, dayIndex) in weekdays" :key="dayIndex" role="columnheader") {{ weekday }}
        .date-picker-month-grid(role="grid")
          template(v-for="(day, index) in month.days" :key="day?.key || `${month.key}-${index}`")
            .date-picker-spacer(v-if="!day")
            Button.date-picker-month-date(
              v-if="day"
              variant="subtle"
              :class="[{active: isSelected(day), 'in-range': isInRange(day), 'with-media': mediaByDay.has(day.key)}, rangeClasses(day, index, month.days)]"
              :disabled="day.disabled"
              :aria-label="formatDate(day.date, {dateStyle: 'full'})"
              :aria-selected="isSelected(day)"
              @click="selectDay(day)"
            )
              DatePickerMediaThumb(v-if="mediaByDay.has(day.key)" :render="renderMedia(mediaByDay.get(day.key))")
              span.date-picker-day-num {{ day.date.getDate() }}
  .date-picker-time(v-if="options.withTime")
    TextField.date-picker-time-input(
      aria-label="Hours"
      inputmode="numeric"
      maxlength="2"
      :model-value="hours"
      @update:model-value="hours = normalizeTime($event, 23)"
    )
    .date-picker-time-delimiter :
    TextField.date-picker-time-input(
      aria-label="Minutes"
      inputmode="numeric"
      maxlength="2"
      :model-value="minutes"
      @update:model-value="minutes = normalizeTime($event, 59)"
    )
  .date-picker-min-time(v-if="options.minTimeDate && minCaptionVisible") {{ t(options.minSendDateLangKey || 'SuggestedPosts.PublishingTime.MinSendTime', [toPlainText(formatTime(effectiveMinTime))]) }}
  .date-picker-repeat(v-if="options.repeat")
    span {{ t(options.repeat.labelLangKey) }}
    Select(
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
    Button.popup-footer-button(
      :variant="options.multiSelectAction?.isDanger && multiSelect ? 'danger' : 'primary'"
      size="lg"
      full-width
      test-id="date-picker-confirm"
      :disabled="confirmDisabled || snapshot.loading"
      @click="confirm"
    ) {{ confirmLabel }}
    Button.popup-footer-button(
      v-if="options.btnDangerLangKey"
      variant="ghost"
      size="lg"
      full-width
      @click="chooseDanger"
    ) {{ t(options.btnDangerLangKey) }}
    Button.popup-footer-button(
      v-for="action in options.footerActions || []"
      :key="action.langKey"
      variant="ghost"
      size="lg"
      full-width
      :disabled="snapshot.loading"
      @click="runFooterAction(action)"
    ) {{ t(action.langKey) }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
@use "../../scss/shared" as *;

.popup-schedule {
  --popup-width: var(--ds-size-420);
  --date-picker-cell: var(--ds-space-10);
  --date-picker-scroll-height: var(--ds-size-320);

  @include respond-to(handhelds) {
    --popup-width: var(--ds-size-320);
    --date-picker-scroll-height: var(--ds-size-280);
  }

  .popup-body {
    padding-inline: var(--ds-space-4);
    padding-bottom: var(--ds-space-1);
  }

  .date-picker {
    &-controls {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex: 0 0 auto;
    }

    &-prev,
    &-next {
      &:disabled {
        visibility: visible;
      }
    }

    &-multiselect {
      &.is-active {
        // !important required because the global `.primary { color: !important }`
        // would otherwise leave the icon coloured the same as the active background.
        color: var(--badge-text-color) !important;
        background-color: var(--primary-color) !important;
      }
    }

    &-month-title {
      font-weight: var(--font-weight-bold);
      font-size: var(--type-heading-size);
      flex: 1 1 auto;
    }

    // Per-month sticky weekday header (rendered inside each month section).
    &-weekdays {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
    }

    &-weekday {
      height: var(--date-picker-cell);
      display: flex;
      align-items: center;
      justify-content: center;
      // font-weight: var(--font-weight-bold);
      font-size: var(--type-secondary-size);
      color: var(--primary-text-color);
    }

    &-scrollable {
      height: var(--date-picker-scroll-height);
      // Hide horizontal overflow caused by absolutely-positioned month sections.
      overflow-x: hidden;
      position: relative;
      // No CSS-level smooth scroll — would also animate the initial position
      // assignment in onMount. Smoothness is opted-in per call via
      // scrollTo({behavior: 'smooth'}) in scrollToSection().
    }

    &-months {
      position: relative;
      width: 100%;
    }

    &-month-section {
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      padding-inline: var(--ds-space-4);
      box-sizing: border-box;
    }

    &-month-label {
      height: var(--date-picker-cell);
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: var(--font-weight-bold);
      font-size: var(--font-size);
      color: var(--primary-text-color);
    }

    &-month-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      row-gap: var(--ds-space-1);
    }

    // Empty alignment cells for days that don't belong to the current month.
    &-spacer {
      width: 100%;
      height: var(--date-picker-cell);
    }

    // ─── Cells ───────────────────────────────────────────────────────────
    // The button itself spans the FULL grid track (so the range bar via ::after
    // can stretch across the gap to neighbouring cells without dependence on
    // the actual track width). The visible "tap target" is a fixed 2.5rem
    // circle painted by ::before — that's what gets the hover/active fill.
    &-month-date {
      position: relative;
      width: 100%;
      height: var(--date-picker-cell);
      min-height: 0;
      padding: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: var(--font-weight-bold);
      font-size: var(--type-body-size);
      color: var(--primary-text-color);
      background: none !important;
      border-radius: 0;

      // The 2.5rem circle (hover, active fill, photo backdrop) — centered in
      // the wider track. Day number & photo render on top via z-index.
      .date-picker-cell-photo,
      &::before {
        position: absolute;
        width: var(--date-picker-cell) !important;
        height: var(--date-picker-cell) !important;
        left: var(--ds-pct-50);
        top: var(--ds-pct-50);
        transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50));
        border-radius: var(--ds-radius-round);
      }

      &::before {
        content: '';
        z-index: 0;
        background-color: transparent;
        transition: background-color var(--ds-duration-fast);
      }

      // Hover — light-grey circle on the 2.5rem element (not on the bar).
      @include hover() {
        &::before {
          background-color: var(--light-secondary-text-color);
        }
      }

      &.danger {
        @include hover() {
          &::before {
            background-color: var(--light-danger-color);
          }
        }
      }

      // Active = single-pick, OR a multi-select range endpoint.
      // Painted as a primary-coloured filled circle on ::before so it sits
      // visually on top of the connecting bar (::after).
      &.active {
        color: var(--badge-text-color);

        &::before {
          background-color: var(--primary-color) !important;
        }
      }

      // Hover on cells INSIDE the multi-select range — match the bar's tone
      // (light-primary) instead of the default neutral grey, so hovering
      // anywhere on the bar feels visually contiguous with it.
      &.in-range {
        @include hover() {
          &::before {
            background-color: var(--light-primary-color);
          }
        }
      }

      // ─── Range selection ───────────────────────────────────────────────
      // The connecting bar is ::after — full track width, full cell height,
      // light-filled-primary colour, painted BEHIND the ::before circle.
      &.in-range::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        right: 0;
        background-color: var(--light-filled-primary-color);
        z-index: -1;
      }

      // Bar reaches a row edge (col 0 / col 6) without an endpoint there —
      // round the bar's outer corner so it doesn't clip flat against the
      // grid boundary.
      &.range-edge-left::after {
        border-top-left-radius: var(--ds-radius-pill);
        border-bottom-left-radius: var(--ds-radius-pill);
      }
      &.range-edge-right::after {
        border-top-right-radius: var(--ds-radius-pill);
        border-bottom-right-radius: var(--ds-radius-pill);
      }

      // For NON-endpoint row-edge cells: also clip the bar to align with the
      // 2.5rem circle's edge instead of extending all the way to the track
      // edge. Otherwise a small "lip" of bar pokes past the visible cell area
      // (no neighbouring cell in this row to absorb the overflow). Endpoints
      // are handled by .range-start / .range-end below.
      &.range-edge-left:not(.range-start)::after {
        left: calc(var(--ds-pct-50) - var(--date-picker-cell) / 2);
      }
      &.range-edge-right:not(.range-end)::after {
        right: calc(var(--ds-pct-50) - var(--date-picker-cell) / 2);
      }

      // Range endpoints — the .active circle visually IS the bar's terminus,
      // so clip the bar at the cell center and drop the rounded outer corner
      // (it would otherwise stick out past the circle). These rules come
      // AFTER range-edge-* so they win at equal specificity.
      &.range-start::after {
        left: var(--ds-pct-50);
        border-top-left-radius: 0;
        border-bottom-left-radius: 0;
      }
      &.range-end::after {
        right: var(--ds-pct-50);
        border-top-right-radius: 0;
        border-bottom-right-radius: 0;
      }

      // Single-day range (start === end on the same cell): no bar at all.
      &.range-start.range-end::after {
        display: none;
      }

      // Endpoint sitting at a ROW boundary with no in-range neighbour to
      // connect to in this row — drop the bar so it doesn't poke past the
      // circle into the empty grid track. Covers e.g. range start at col 6
      // (next cell is in another row) and range end at col 0.
      &.range-start.range-edge-right::after,
      &.range-end.range-edge-left::after {
        display: none;
      }

      .date-picker-native-layout.is-rtl & {
        &.range-start::after {
          left: 0;
          right: var(--ds-pct-50);
          border-top-right-radius: 0;
          border-bottom-right-radius: 0;
        }

        &.range-end::after {
          left: var(--ds-pct-50);
          right: 0;
          border-top-left-radius: 0;
          border-bottom-left-radius: 0;
        }

        &.range-start.range-edge-right::after,
        &.range-end.range-edge-left::after {
          display: block;
        }

        &.range-start.range-edge-left::after,
        &.range-end.range-edge-right::after {
          display: none;
        }
      }

      // Cell that has media in the chat — circular thumb sits on top of the
      // bar (z:1) but behind the day number (z:2).
      &.with-media {
        color: var(--ds-color-white) !important;

        .date-picker-cell-photo {
          overflow: hidden;
          pointer-events: none;
          z-index: 1;
          // Animate the thumb shrink/grow when the cell enters/leaves the
          // multi-select range — handed off to the .in-range rule below.
          transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50)) scale(1);
          transition: transform var(--transition-standard-in);

          img,
          canvas {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
          }

          // Subtle dim so the day number stays legible.
          &::after {
            content: '';
            position: absolute;
            inset: 0;
            background: var(--ds-black-35);
            border-radius: inherit;
          }
        }

        // Inside a multi-select range — shrink the photo to 80% so the bar
        // becomes the dominant visual; the day number sits clearly on the bar.
        &.in-range,
        &.active {
          .date-picker-cell-photo {
            transform: translate(var(--ds-pct-neg-50), var(--ds-pct-neg-50)) scale(.8);
          }
        }
      }
    }

    &-day-num {
      font: inherit;
      color: inherit;
      pointer-events: none;
      position: relative;
      z-index: 2; // sit on top of both the range bar and the photo overlay
    }

    // ─── Time inputs (unchanged) ───────────────────────────────────────────
    &-time {
      display: flex;
      justify-content: center;
      margin: var(--ds-space-4) 0;

      @include respond-to(handhelds) {
        margin-bottom: var(--ds-space-5);
      }

      .input-field {
        width: var(--ds-size-80);

        &-input {
          text-align: center;
        }
      }

      &-delimiter {
        padding: var(--ds-space-3-5) var(--ds-space-5);
        font-weight: var(--font-weight-bold);
      }
    }
  }

  &-secondary {
    margin-top: var(--ds-space-2) !important;
  }

  &-repeat {
    margin-inline: var(--section-padding-inline);

    .row-right {
      display: flex;
      align-items: center;
      gap: var(--ds-space-2);
    }
  }
}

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

.date-picker-native-layout .date-picker-time .date-picker-time-input {
  width: var(--ds-size-80);

  input {
    text-align: center;
  }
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
