<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import formatNumber from '@helpers/number/formatNumber';
import rootScope from '@lib/rootScope';
import styles from './starsRatingPopup.module.scss';

const props = defineProps({controller: {type: Object, required: true}, popupProps: {type: Object, required: true}});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const isFuture = ref(false);
const userFull = computed(() => props.popupProps.userFull || {});
const currentRating = computed(() => userFull.value.stars_rating || {stars: 0, level: 0, current_level_stars: 0});
const futureRating = computed(() => userFull.value.stars_my_pending_rating);
const rating = computed(() => isFuture.value && futureRating.value ? futureRating.value : currentRating.value);
const personal = computed(() => props.popupProps.user?.id === rootScope.myId);
const negative = computed(() => rating.value.level < 0);
const progress = computed(() => {
  if(negative.value) return 50;
  if(rating.value.next_level_stars === undefined) return 100;
  const range = Number(rating.value.next_level_stars) - Number(rating.value.current_level_stars);
  return range > 0 ? Math.max(0, Math.min(100, (Number(rating.value.stars) - Number(rating.value.current_level_stars)) * 100 / range)) : 0;
});
const pendingStars = computed(() => Number(futureRating.value?.stars || 0) - Number(currentRating.value.stars || 0));
const futureDate = computed(() => userFull.value.stars_my_pending_rating_date || 0);
const firstName = computed(() => props.popupProps.user?.first_name || '');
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

function badgeClass(active) {
  return active ? `${styles.badge} ${styles.active}` : styles.badge;
}

onBeforeUnmount(() => i18n.dispose?.());

const closeIcon = getIconContent('close');
const nextIcon = getIconContent('next');
</script>

<template lang="pug">
div(:class="styles.popup" data-testid="stars-rating-popup-content")
  header(:class="styles.header")
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ closeIcon }}
  div(:class="styles.progress" :data-negative="negative")
    div(:class="styles.progressBar" :style="{width: progress + '%'}")
    strong(:class="styles.progressValue") {{ formatNumber(Number(rating.stars)) }}
    span(:class="styles.progressFrom") {{ negative ? t('StarsRating.Negative') : t('StarsRating.Level', [rating.level]) }}
    span(:class="styles.progressTo") {{ negative ? '' : t('StarsRating.Level', [rating.level + 1]) }}
  p(v-if="negative && !futureRating" :class="styles.description" data-negative="true") {{ t(personal ? 'StarsRating.NegativeDescriptionMy' : 'StarsRating.NegativeDescription', [personal ? Math.abs(Number(rating.stars)).toString() : firstName]) }}
  div(v-if="futureRating" :class="styles.description")
    span {{ pendingText() }}
    button(type="button" :class="styles.preview" @click="isFuture = !isFuture")
      span {{ t(isFuture ? 'StarsRating.Back' : 'StarsRating.Preview') }}
      span.tgico(aria-hidden="true") {{ nextIcon }}
  h2(:class="styles.title") {{ t('StarsRating.Title') }}
  p(:class="styles.subtitle") {{ t(personal ? 'StarsRating.SubtitleMy' : 'StarsRating.Subtitle', [firstName]) }}
  ul(:class="styles.list")
    li(v-for="row in rows" :key="row.title" :class="styles.row")
      span.tgico(:class="styles.rowIcon" aria-hidden="true") {{ getIconContent(row.icon) }}
      div
        strong {{ t(row.title) }}
        small(:class="badgeClass(row.active)") {{ badge(row.active) }} {{ t(row.subtitle) }}
  footer(:class="styles.footer")
    button.btn-primary(type="button" @click="props.controller.requestClose()") {{ t('StarsRating.Understood') }}
</template>
