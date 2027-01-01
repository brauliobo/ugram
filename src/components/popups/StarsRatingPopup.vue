<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import PopupLayout from '@/vue/common/layout/PopupLayout.vue';
import Row from '@/vue/common/layout/Row.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import formatNumber from '@helpers/number/formatNumber';
import backend from '@backend';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const isFuture = ref(false);
const userFull = computed(() => props.popupProps.userFull);
const ratingInfo = computed(() => backend.model.peer.starsRating(userFull.value));
const currentRating = computed(() => ratingInfo.value || {stars: 0, level: 0, currentLevelStars: 0});
const futureRating = computed(() => ratingInfo.value?.pending);
const rating = computed(() => isFuture.value && futureRating.value ? futureRating.value : currentRating.value);
const personal = computed(() => props.popupProps.user?.id === backend.session.peekMyId());
const negative = computed(() => rating.value.level < 0);
const progress = computed(() => {
  if(negative.value) return 50;
  if(rating.value.nextLevelStars === undefined) return 100;
  const range = Number(rating.value.nextLevelStars) - Number(rating.value.currentLevelStars);
  return range > 0 ? Math.max(0, Math.min(100, (Number(rating.value.stars) - Number(rating.value.currentLevelStars)) * 100 / range)) : 0;
});
const pendingStars = computed(() => Number(futureRating.value?.stars || 0) - Number(currentRating.value.stars || 0));
const futureDate = computed(() => futureRating.value?.date || 0);
const firstName = computed(() => backend.model.peer.firstName(props.popupProps.user));
const rows = [
  {icon: 'gift', title: 'StarsRating.Row1Title', subtitle: 'StarsRating.Row1Subtitle', active: true},
  {icon: 'group_star', title: 'StarsRating.Row2Title', subtitle: 'StarsRating.Row2Subtitle', active: true},
  {icon: 'reload_star', title: 'StarsRating.Row3Title', subtitle: 'StarsRating.Row3Subtitle', active: false}
];

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function pendingText() {
  const seconds = Math.max(0, futureDate.value - Date.now() / 1000);
  return t(isFuture.value ? 'StarsRating.FutureDescription' : 'StarsRating.PendingDescription', [Math.ceil(seconds / 86400), pendingStars.value.toString()]);
}

function badge(active) {
  return t(active ? 'StarsRating.BadgeAdded' : 'StarsRating.BadgeDeducted');
}

onBeforeUnmount(() => i18n.dispose?.());
</script>

<template lang="pug">
PopupLayout.stars-rating-popup(
  :scrollable="false"
  gap="md"
  data-testid="stars-rating-popup-content"
)
  template(#header="")
    Stack(direction="row" align="center")
      Button(
        variant="ghost"
        size="sm"
        icon="close"
        :aria-label="t('Close')"
        @click="props.controller.requestClose()"
      )
  .stars-rating-progress(:data-negative="negative")
    .stars-rating-progress-bar(:style="{width: progress + '%'}")
    strong.stars-rating-progress-value {{ formatNumber(Number(rating.stars)) }}
    span.stars-rating-progress-from {{ negative ? t('StarsRating.Negative') : t('StarsRating.Level', [rating.level]) }}
    span.stars-rating-progress-to {{ negative ? '' : t('StarsRating.Level', [rating.level + 1]) }}
  p.stars-rating-description(v-if="negative && !futureRating" data-negative="true") {{ t(personal ? 'StarsRating.NegativeDescriptionMy' : 'StarsRating.NegativeDescription', [personal ? Math.abs(Number(rating.stars)).toString() : firstName]) }}
  Stack.stars-rating-description(v-if="futureRating" direction="row" align="center" justify="center" gap="xs" wrap)
    span {{ pendingText() }}
    button.stars-rating-preview(type="button" @click="isFuture = !isFuture")
      span {{ t(isFuture ? 'StarsRating.Back' : 'StarsRating.Preview') }}
      Icon(name="next" size="sm" accent)
  h2.stars-rating-title {{ t('StarsRating.Title') }}
  p.stars-rating-subtitle {{ t(personal ? 'StarsRating.SubtitleMy' : 'StarsRating.Subtitle', [firstName]) }}
  Stack.stars-rating-list(direction="column" gap="sm")
    Row.stars-rating-row(
      v-for="row in rows"
      :key="row.title"
      compact
    )
      template(#leading="")
        Icon(:name="row.icon" size="2xl" accent)
      strong.stars-rating-row-title {{ t(row.title) }}
      small.stars-rating-row-subtitle
        span.stars-rating-badge(:class="{'is-active': row.active}") {{ badge(row.active) }}
        | {{ t(row.subtitle) }}
  template(#footer="")
    Button(
      variant="primary"
      size="lg"
      full-width
      @click="props.controller.requestClose()"
    ) {{ t('StarsRating.Understood') }}
</template>

<style scoped>
.stars-rating-popup {
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  padding: var(--ds-space-4);
  border-radius: var(--ds-radius-xl);
  background: var(--surface-color);
}

.stars-rating-progress {
  position: relative;
  height: var(--ds-space-12);
  margin-top: var(--ds-space-2);
  margin-bottom: var(--ds-space-4);
  padding: var(--ds-space-1-5) var(--ds-space-4);
  border-radius: var(--ds-radius-pill);
  background: var(--secondary-bg-color);
}

.stars-rating-progress-bar {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: inherit;
  background: var(--primary-color);
}

.stars-rating-progress[data-negative="true"] .stars-rating-progress-bar {
  background: var(--danger-color);
}

.stars-rating-progress-value,
.stars-rating-progress-from,
.stars-rating-progress-to {
  position: relative;
  z-index: 1;
}

.stars-rating-progress-value {
  display: block;
  padding-top: var(--ds-space-1);
  color: var(--ds-color-white);
  font-size: var(--ds-text-xl-lg);
  text-align: center;
}

.stars-rating-progress-from,
.stars-rating-progress-to {
  position: absolute;
  top: var(--ds-space-13);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.stars-rating-progress-from {
  inset-inline-start: var(--ds-space-1);
}

.stars-rating-progress-to {
  inset-inline-end: var(--ds-space-1);
}

.stars-rating-description {
  margin: var(--ds-space-2) 0 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-ratio-normal);
  text-align: center;
}

.stars-rating-description[data-negative="true"] {
  color: var(--danger-color);
}

.stars-rating-preview {
  display: inline-flex;
  align-items: center;
  gap: var(--ds-space-1);
  border: 0;
  background: transparent;
  color: var(--primary-color);
  cursor: pointer;
}

.stars-rating-title {
  margin: var(--ds-space-4) 0 0;
  font-size: var(--ds-text-3xl);
  text-align: center;
}

.stars-rating-subtitle {
  margin: 0;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-ratio-normal);
  text-align: center;
  text-wrap: balance;
}

.stars-rating-list {
  margin-top: var(--ds-space-2);
}

.stars-rating-row {
  padding-inline: 0;
}

.stars-rating-row-title {
  display: block;
}

.stars-rating-row-subtitle {
  display: block;
  margin-top: var(--ds-space-0-5);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-ratio-normal);
}

.stars-rating-badge {
  display: inline-block;
  margin-inline-end: var(--ds-space-1);
  padding: var(--ds-space-0-5) var(--ds-space-1);
  border-radius: var(--ds-radius-xs);
  background: var(--secondary-text-color);
  color: var(--ds-color-white);
  font-size: var(--ds-text-xs);
  text-transform: uppercase;
}

.stars-rating-badge.is-active {
  background: var(--primary-color);
}
</style>
