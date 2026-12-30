<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import ripple from '@components/ripple';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import TextField from '@/vue/common/inputs/TextField.vue';
import Stack from '@/vue/common/layout/Stack.vue';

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

function onStarsInput(value, event) {
  props.controller.setStars(value);
  if(event?.target) event.target.value = snapshot.value.stars;
}

function clearTimestamp(event) {
  event.stopPropagation();
  props.controller.setTimestamp(undefined);
}

i18nAdapter.subscribe(() => languageVersion.value++, lifecycle);
onMounted(() => {
  const offerButtonEl = offerButton.value?.$el || offerButton.value;
  if(offerButtonEl) disposeRipple = ripple(offerButtonEl).dispose;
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
  Stack(direction="column" gap="xl")
    Stack(direction="column" gap="xs")
      .suggest-post-field.is-hover-enabled(:class="{'is-error': snapshot.isBadPrice}")
        .suggest-post-field__border-thin
        .suggest-post-field__border-thick
        .suggest-post-side.suggest-post-side-first
          Icon.suggest-post-star(name="star_filled" size="xl" accent)
        TextField.suggest-post-input(
          ref="starsInput"
          variant="plain"
          input-test-id="suggest-post-stars"
          type="number"
          inputmode="numeric"
          :model-value="snapshot.stars"
          :aria-label="t('SuggestedPosts.EnterPrice.Label')"
          :aria-invalid="snapshot.isBadPrice"
          :aria-describedby="snapshot.isBadPrice ? 'suggest-post-price-error' : 'suggest-post-price-description'"
          @input="onStarsInput"
        )
        label.suggest-post-label.suggest-post-field__label(
          :class="{'is-active': !!snapshot.stars}"
          :id="snapshot.isBadPrice ? 'suggest-post-price-error' : undefined"
        ) {{ snapshot.isBadPrice ? t('SuggestedPosts.EnterPrice.MinOffer', [String(snapshot.minStars)]) : t('SuggestedPosts.EnterPrice.Label') }}
        .suggest-post-side.suggest-post-side-last(v-if="snapshot.willReceiveDollars")
          | ~{{ numberThousandSplitter(snapshot.willReceiveDollars, ',') }}$
      #suggest-post-price-description.suggest-post-caption {{ t('SuggestedPosts.EnterPrice.Description') }}

    Stack(direction="column" gap="xs")
      .suggest-post-time.suggest-post-field.is-clickable.is-hover-enabled(
        data-testid="suggest-post-time"
        :class="{'has-end-button': !!snapshot.timestamp}"
        role="button"
        tabindex="0"
        :aria-label="`${t('SuggestedPosts.PublishingTime.Label')}: ${timestampLabel}`"
        @click="controller.openDatePicker()"
        @keydown.enter.prevent="controller.openDatePicker()"
        @keydown.space.prevent="controller.openDatePicker()"
      )
        .suggest-post-field__border-thin
        .suggest-post-field__border-thick
        .suggest-post-field__stub {{ timestampLabel }}
        span.suggest-post-time-label.suggest-post-field__label.is-active {{ t('SuggestedPosts.PublishingTime.Label') }}
        .suggest-post-side.suggest-post-side-last
          Button.suggest-post-clear-time(
            v-if="snapshot.timestamp"
            variant="subtle"
            size="sm"
            icon="cross"
            icon-only
            tabindex="-1"
            :aria-label="t('Clear')"
            @click="clearTimestamp"
          )
          Icon.suggest-post-dropdown(v-if="!snapshot.timestamp" name="down" size="xl" muted)
      .suggest-post-caption {{ t('SuggestedPosts.PublishingTime.Description') }}

    Button.suggest-post-submit(
      ref="offerButton"
      variant="primary"
      size="lg"
      type="submit"
      full-width
      test-id="suggest-post-submit"
      :disabled="snapshot.hasErrors"
    ) {{ t('SuggestedPosts.MakeAnOffer') }}
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
@use '../../../scss/variables.scss' as *;
@use '../../../scss/mixins.scss' as *;

.suggest-post-content {
  padding: var(--ds-space-2) 0;
}

.suggest-post-field {
  --height: var(--ds-space-13-5);
  --border-radius: #{$border-radius-medium};
  --padding-horizontal: var(--ds-space-4);
  box-sizing: border-box;
  position: relative;
  display: flex;
  align-items: center;
  height: var(--height);
  padding: 0 var(--padding-horizontal);
  border-radius: var(--border-radius);
  cursor: text;

  &.is-clickable {
    cursor: pointer;
  }

  &.has-end-button {
    padding-right: calc(var(--padding-horizontal) - var(--ds-space-2));
  }

  &.is-hover-enabled:hover:not(.is-error) .suggest-post-field__border-thin {
    border-color: var(--primary-color);
  }

  &:focus-within .suggest-post-field__border-thick {
    opacity: 1;
  }

  &:focus-within .suggest-post-field__label,
  .suggest-post-field__label.is-active {
    --cover-padding: var(--ds-space-1);
    font-size: var(--ds-text-base);
    top: 0;
    left: calc(var(--padding-horizontal) - var(--cover-padding));
    padding: 0 var(--cover-padding);
    background-color: var(--surface-color);
  }

  &:focus-within .suggest-post-field__label {
    color: var(--primary-color);
    font-weight: var(--ds-weight-bold);
  }

  &.is-hover-enabled:hover:not(.is-error) .suggest-post-field__label {
    color: var(--primary-color);
  }

  &.is-error .suggest-post-field__border-thin,
  &.is-error .suggest-post-field__border-thick {
    border-color: var(--danger-color);
  }

  &.is-error .suggest-post-field__label {
    color: var(--danger-color);
  }
}

.suggest-post-field__border-thin,
.suggest-post-field__border-thick {
  position: absolute;
  inset: 0;
  border-style: solid;
  border-radius: var(--border-radius);
  pointer-events: none;
}

.suggest-post-field__border-thin {
  border: var(--ds-border-input-search);

  @include animation-level-global(2) {
    transition: border-color var(--ds-duration-md);
  }
}

.suggest-post-field__border-thick {
  border: var(--ds-border-primary);
  opacity: 0;

  @include animation-level-global(2) {
    transition: opacity var(--ds-duration-md);
  }
}

.suggest-post-field__stub {
  height: 100%;
  flex: 1;
  display: flex;
  align-items: center;
}

.suggest-post-field__label {
  position: absolute;
  left: var(--ds-space-11);
  top: var(--ds-pct-50);
  transform: translateY(var(--ds-pct-neg-50));
  font-size: var(--ds-text-xl);
  line-height: var(--ds-leading-none);
  color: $placeholder-color;
  pointer-events: none;
  text-align: start;

  @include animation-level-global(2) {
    transition: transform var(--ds-duration-md), top var(--ds-duration-md), font-size var(--ds-duration-md), color var(--ds-duration-md), font-weight var(--ds-duration-instant) var(--ds-duration-xs);
  }
}

.suggest-post-side {
  display: flex;
  align-items: center;
  color: var(--secondary-text-color);
  white-space: nowrap;
}

.suggest-post-side-first {
  margin-inline: 0 var(--ds-space-1);
}

.suggest-post-side-last {
  margin-inline: var(--ds-space-1) 0;
}

.suggest-post-input {
  height: 100%;
  flex: 1;
  min-width: 0;

  :deep(.ds-text-field__control) {
    height: 100%;
  }

  :deep(.ds-text-field__input) {
    border: none;
    outline: none;
    font-size: var(--ds-text-xl);
    padding: 0;
    margin: 0;
    height: 100%;

    &[type=number]::-webkit-inner-spin-button,
    &[type=number]::-webkit-outer-spin-button {
      -webkit-appearance: none;
      margin: 0;
    }

    &[type=number] {
      -moz-appearance: textfield;
      appearance: textfield;
    }
  }
}

.suggest-post-caption {
  padding: var(--ds-space-1) var(--ds-space-4);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-md);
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
