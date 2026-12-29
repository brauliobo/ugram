<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import ripple from '@components/ripple';
import fieldStyles from '@components/simpleFormField/styles.module.scss';

const props = defineProps({
  controller: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const offerButton = ref();
const starsInput = ref();
const snapshot = ref(props.controller.getSnapshot());
let disposeRipple;
let focusFrame;
const unsubscribeController = props.controller.subscribe((nextSnapshot) => snapshot.value = nextSnapshot);

const direction = computed(() => {
  languageVersion.value;
  if(props.controller.rtl !== undefined) return props.controller.rtl ? 'rtl' : 'ltr';
  return i18nAdapter.getSnapshot().isRTL ? 'rtl' : 'ltr';
});
const timestampLabel = computed(() => {
  languageVersion.value;
  return snapshot.value.formattedTimestamp || t('SuggestedPosts.PublishingTime.Anytime');
});

function t(key, args) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function onStarsInput(event) {
  props.controller.setStars(event.currentTarget.value);
  event.currentTarget.value = snapshot.value.stars;
}

function clearTimestamp(event) {
  event.stopPropagation();
  props.controller.setTimestamp(undefined);
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  disposeRipple = ripple(offerButton.value).dispose;
  focusFrame = requestAnimationFrame(() => starsInput.value?.focus());
});
onBeforeUnmount(() => {
  cancelAnimationFrame(focusFrame);
  unsubscribeController();
  disposeRipple?.();
  lifecycle.dispose();
});
</script>

<template lang="pug">
form.suggest-post-content(
  data-testid="suggest-post-content"
  :dir="direction"
  @submit.prevent="controller.finish()"
)
  div(
    :class="[fieldStyles.Container, fieldStyles.fixedHeight, fieldStyles.hoverEnabled, {[fieldStyles.error]: snapshot.isBadPrice}]"
  )
    div(:class="fieldStyles.BorderThin")
    div(:class="fieldStyles.BorderThick")
    div.suggest-post-side.suggest-post-side-first(:class="fieldStyles.SideContent")
      span.suggest-post-star.tgico(aria-hidden="true") {{ getIconContent('star_filled') }}
    input.suggest-post-input(
      ref="starsInput"
      :class="fieldStyles.Input"
      data-testid="suggest-post-stars"
      type="number"
      inputmode="numeric"
      :value="snapshot.stars"
      :aria-invalid="snapshot.isBadPrice"
      :aria-describedby="snapshot.isBadPrice ? 'suggest-post-price-error' : 'suggest-post-price-description'"
      @input="onStarsInput"
    )
    label.suggest-post-label(
      :class="[fieldStyles.Label, {[fieldStyles.active]: !!snapshot.stars}]"
      :style="{'--offset': '44px'}"
      :id="snapshot.isBadPrice ? 'suggest-post-price-error' : undefined"
    ) {{ snapshot.isBadPrice ? t('SuggestedPosts.EnterPrice.MinOffer', [String(snapshot.minStars)]) : t('SuggestedPosts.EnterPrice.Label') }}
    div.suggest-post-side.suggest-post-side-last(:class="fieldStyles.SideContent" v-if="snapshot.willReceiveDollars")
      | ~{{ numberThousandSplitter(snapshot.willReceiveDollars, ',') }}$
  #suggest-post-price-description.suggest-post-caption {{ t('SuggestedPosts.EnterPrice.Description') }}

  .suggest-post-spacer

  .suggest-post-time(
    data-testid="suggest-post-time"
    :class="[fieldStyles.Container, fieldStyles.fixedHeight, fieldStyles.clickable, fieldStyles.hoverEnabled, {[fieldStyles.withEndButtonIcon]: !!snapshot.timestamp}]"
    role="button"
    tabindex="0"
    :aria-label="`${t('SuggestedPosts.PublishingTime.Label')}: ${timestampLabel}`"
    @click="controller.openDatePicker()"
    @keydown.enter.prevent="controller.openDatePicker()"
    @keydown.space.prevent="controller.openDatePicker()"
  )
    div(:class="fieldStyles.BorderThin")
    div(:class="fieldStyles.BorderThick")
    div(:class="fieldStyles.InputStub") {{ timestampLabel }}
    span.suggest-post-time-label(:class="[fieldStyles.Label, fieldStyles.active]") {{ t('SuggestedPosts.PublishingTime.Label') }}
    div.suggest-post-side.suggest-post-side-last(:class="fieldStyles.SideContent")
      button.btn-icon.suggest-post-clear-time(
        v-if="snapshot.timestamp"
        type="button"
        tabindex="-1"
        :aria-label="t('Clear')"
        @click="clearTimestamp"
      )
        span.tgico(aria-hidden="true") {{ getIconContent('cross') }}
      span.suggest-post-dropdown.tgico(v-if="!snapshot.timestamp" aria-hidden="true") {{ getIconContent('down') }}
  .suggest-post-caption {{ t('SuggestedPosts.PublishingTime.Description') }}

  .suggest-post-spacer

  button.btn-primary.btn-color-primary.btn-large.suggest-post-submit(
    ref="offerButton"
    type="submit"
    data-testid="suggest-post-submit"
    :disabled="snapshot.hasErrors"
  ) {{ t('SuggestedPosts.MakeAnOffer') }}
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.suggest-post-content {
  padding: var(--ds-space-2) 0;
}

.suggest-post-side {
  display: flex;
  align-items: center;
  white-space: nowrap;
}

.suggest-post-side-first {
  margin-inline: 0 var(--ds-space-1);
}

.suggest-post-side-last {
  margin-inline: var(--ds-space-1) 0;
}

.suggest-post-star,
.suggest-post-dropdown {
  display: flex;
  color: var(--secondary-text-color);
  font-size: var(--ds-text-3xl);
}

.suggest-post-star {
  color: var(--primary-color);
}

.suggest-post-input {
  min-width: 0;
}

.suggest-post-label,
.suggest-post-time-label {
  text-align: start;
}

.suggest-post-caption {
  padding: var(--ds-space-1) var(--ds-space-4);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
}

.suggest-post-spacer {
  height: var(--ds-space-8);
}

.suggest-post-time {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
}

.suggest-post-clear-time {
  margin: calc(var(--ds-space-2) * -1);
}

.suggest-post-submit {
  width: 100%;
}

@media (max-width: bp.$mobile-sm) {
  .suggest-post-content {
    padding-bottom: max(var(--ds-space-2), env(safe-area-inset-bottom));
  }
}
</style>
