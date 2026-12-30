<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {formatSystemTimestamp} from '@helpers/date';
import getPollCountryName from '@helpers/getPollCountryName';
import {oneDayInSeconds, oneHourInSeconds, oneWeekInSeconds} from '@lib/constants';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import CheckCircle from '@/vue/common/display/CheckCircle.vue';
import SectionHeader from '@/vue/common/layout/SectionHeader.vue';
import StateBlock from '@/vue/common/layout/StateBlock.vue';
import CreatePollMediaAttachment from './CreatePollMediaAttachment.vue';
import PollRichInput from './PollRichInput.vue';
import Checkbox from '@/vue/common/inputs/Checkbox.vue';
import Select from '@/vue/common/inputs/Select.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const poll = props.popupProps.pollController;
const model = poll.model;
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const state = shallowRef(snapshot());
const countries = shallowRef();
const validationVisible = ref(false);
const durationOptions = [
  oneHourInSeconds,
  oneHourInSeconds * 3,
  oneHourInSeconds * 8,
  oneDayInSeconds,
  oneDayInSeconds * 3,
  oneWeekInSeconds
];
let unsubscribe;

function snapshot() {
  return {...model.state, pollOptions: model.state.pollOptions.map((option) => ({...option}))};
}

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

const canSubmit = computed(() => {
  state.value;
  return model.canSubmit;
});
const optionsLeft = computed(() => Math.max(0, model.limits.maxOptions -
  state.value.pollOptions.filter((option) => option.text || option.attachment).length));
const countryLabel = computed(() => {
  if(!state.value.countriesIso2.length) return t('NewPoll.ChooseCountry');
  if(state.value.countriesIso2.length === 1) return getPollCountryName(state.value.countriesIso2[0]);
  return t('NewPoll.CountriesCount', [state.value.countriesIso2.length]);
});
const durationLabel = computed(() => {
  const limit = state.value.timeLimit;
  if(limit?.type === 'timestamp') {
    return formatSystemTimestamp(limit.timestamp);
  }
  const hours = Math.round((limit?.duration || oneDayInSeconds) / oneHourInSeconds);
  return hours < 24 ? `${hours} h` : `${Math.round(hours / 24)} d`;
});
const pollDurationOptions = computed(() => [
  ...durationOptions.map((duration) => ({
    value: duration,
    label: duration === state.value.timeLimit?.duration ? durationLabel.value : `${duration / oneHourInSeconds} h`
  })),
  {
    value: 'custom',
    label: state.value.timeLimit?.type === 'timestamp' ? durationLabel.value : t('Other')
  }
]);

function updateText(field, value, entities) {
  model.updateText(field, value, entities);
}

function updateOption(index, value, entities) {
  model.updateOption(index, {text: value, entities});
}

function optionDuplicate(option) {
  return !!option.text && state.value.pollOptions.filter((item) => item.text === option.text).length > 1;
}

async function optionKeydown(index, event) {
  if(event.key === 'Backspace' && !model.state.pollOptions[index].text) {
    event.preventDefault();
    model.removeOption(index);
    await nextTick();
    document.querySelector(`[data-poll-option="${Math.max(0, index - 1)}"]`)?.focus();
  } else if(event.key === 'Enter') {
    event.preventDefault();
    await nextTick();
    document.querySelector(`[data-poll-option="${index + 1}"]`)?.focus();
  }
}

function setAttachment(slot, attachment, index) {
  if(slot === 'option') model.updateOption(index, {attachment});
  else model.update({[`${slot}Attachment`]: attachment});
}

function setDuration(value) {
  if(value === 'custom') {
    poll.openCustomDuration();
    return;
  }
  model.update({timeLimit: {type: 'duration', duration: +value}});
}

function submit() {
  validationVisible.value = true;
  if(!poll.submit()) {
    if(model.isBroadcast && state.value.limitByCountry && !state.value.countriesIso2.length) {
      (countries.value?.$el || countries.value)?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }
    return;
  }
  props.controller.forceHide();
}

function validationMessage() {
  if(!validationVisible.value || canSubmit.value) return '';
  if(!state.value.question) return t('AskAQuestion');
  if(state.value.question.length > model.limits.maxQuestionLength) return t('Error.TextTooLong');
  const realOptions = state.value.pollOptions.filter((option) => option.text || option.attachment);
  if(realOptions.length < 2 || realOptions.some((option) => !option.text)) return t('NewPoll.Option');
  if(realOptions.some(optionDuplicate)) return t('NewPoll.OptionDuplicate');
  if(state.value.hasCorrectAnswer && !realOptions.some((option) => option.checked)) return t('NewPoll.CorrectAnswerNeeded');
  return t('Error.AnError');
}

onMounted(async() => {
  unsubscribe = model.subscribe(() => state.value = snapshot());
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  void poll.initialize();
  await nextTick();
});

onBeforeUnmount(() => {
  unsubscribe?.();
  lifecycle.dispose();
  poll.dispose();
});
</script>

<template lang="pug">
.create-poll
  header.create-poll__header
    Button.create-poll__close.btn-icon(variant="subtle" size="md" icon="close" icon-size="lg" icon-only :aria-label="t('Close')" @click="controller.requestClose()")
    h2.create-poll__title {{ t('NewPoll') }}
    Button.create-poll__submit(
      variant="primary"
      size="md"
      test-id="create-poll-submit"
      :disabled="!canSubmit"
      @click="submit"
    ) {{ t('Create') }}
  .create-poll__body
    section.create-poll__section(aria-labelledby="poll-question-heading")
      h3#poll-question-heading.sr-only {{ t('AskAQuestion') }}
      label.create-poll__field
        span {{ t('AskAQuestion') }}
        PollRichInput(
          autofocus
          test-id="create-poll-question"
          :label="t('AskAQuestion')"
          :max-length="model.limits.maxQuestionLength"
          :multiline="true"
          :placeholder-key="'AskAQuestion'"
          :value="state.question"
          @change="(value, entities) => updateText('question', value, entities)"
        )
        small {{ state.question.length }}/{{ model.limits.maxQuestionLength }}
      .create-poll__field-row
        label.create-poll__field
          span {{ t('DescriptionOptionalPlaceholder') }}
          PollRichInput(
            :formatting="true"
            :label="t('DescriptionOptionalPlaceholder')"
            :max-length="model.limits.maxDescriptionLength"
            :multiline="true"
            :placeholder-key="'DescriptionOptionalPlaceholder'"
            :value="state.description"
            @change="(value, entities) => updateText('description', value, entities)"
          )
          small {{ state.description.length }}/{{ model.limits.maxDescriptionLength }}
        CreatePollMediaAttachment(
          v-if="poll.supportedFor('description').length"
          :attachment="state.descriptionAttachment"
          :managers="poll.managers"
          :on-attach="(attachment) => setAttachment('description', attachment)"
          :select-media="popupProps.selectMedia"
          :supported-media-types="poll.supportedFor('description')"
        )
    section.create-poll__section(
      aria-labelledby="poll-options-heading"
      :role="state.hasCorrectAnswer && !state.allowMultipleAnswers ? 'radiogroup' : undefined"
    )
      SectionHeader#poll-options-heading.create-poll__section-header(:title="t('PollOptions')")
      .create-poll__option(
        v-for="(option, index) in state.pollOptions"
        :key="option.id"
        :class="{'is-placeholder': !option.text && !option.attachment}"
      )
        Button.create-poll__correct(
          v-if="state.hasCorrectAnswer"
          variant="subtle"
          size="xs"
          :test-id="`poll-correct-${index}`"
          :role="state.allowMultipleAnswers ? 'checkbox' : 'radio'"
          :aria-checked="!!option.checked"
          :disabled="!option.text && !option.attachment"
          :aria-label="t('NewPoll.SetCorrectAnswer')"
          @click="model.toggleCorrect(index)"
        )
          CheckCircle(:checked="!!option.checked" :disabled="!option.text && !option.attachment" size="md")
        .create-poll__reorder(v-if="option.text || option.attachment")
          Button.create-poll__reorder-btn(variant="ghost" size="xs" :aria-label="t('MoveUp')" :disabled="index === 0" @click="model.moveOption(index, -1)") ↑
          Button.create-poll__reorder-btn(variant="ghost" size="xs" :aria-label="t('MoveDown')" :disabled="index >= state.pollOptions.length - 2" @click="model.moveOption(index, 1)") ↓
        label.create-poll__field
          span.sr-only {{ option.text || t(index === state.pollOptions.length - 1 ? 'NewPoll.OptionsAddOption' : 'NewPoll.Option') }}
          PollRichInput(
            :label="t(index === state.pollOptions.length - 1 ? 'NewPoll.OptionsAddOption' : 'NewPoll.Option')"
            :max-length="model.limits.maxOptionLength"
            :option-index="index"
            :placeholder-key="index === state.pollOptions.length - 1 ? 'NewPoll.OptionsAddOption' : 'NewPoll.Option'"
            :test-id="`create-poll-option-${index}`"
            :value="option.text"
            @change="(value, entities) => updateOption(index, value, entities)"
            @keydown="optionKeydown(index, $event)"
          )
        CreatePollMediaAttachment(
          v-if="(option.text || option.attachment) && poll.supportedFor('option').length"
          :attachment="option.attachment"
          :managers="poll.managers"
          :on-attach="(attachment) => setAttachment('option', attachment, index)"
          :select-media="popupProps.selectMedia"
          :supported-media-types="poll.supportedFor('option')"
        )
      p.create-poll__caption {{ optionsLeft ? t('NewPoll.OptionsLeft', [optionsLeft]) : t('NewPoll.MaxOptions') }}
    section.create-poll__section(aria-labelledby="poll-settings-heading")
      SectionHeader#poll-settings-heading.create-poll__section-header(:title="t('Settings')")
      Checkbox.create-poll__setting(
        v-if="!model.isBroadcast"
        variant="toggle"
        :align-right="true"
        input-test-id="poll-show-who-voted"
        :checked="state.showWhoVoted"
        @change="model.toggle('showWhoVoted')"
      )
        span
          strong {{ t('NewPoll.ShowWhoVoted') }}
          small {{ t('NewPoll.ShowWhoVotedSubtitle') }}
      Checkbox.create-poll__setting(
        variant="toggle"
        :align-right="true"
        input-test-id="poll-multiple-answers"
        :checked="state.allowMultipleAnswers"
        @change="model.toggle('allowMultipleAnswers')"
      )
        span
          strong {{ t('NewPoll.AllowMultipleAnswers') }}
          small {{ t('NewPoll.AllowMultipleAnswersSubtitle') }}
      Checkbox.create-poll__setting(
        v-if="!model.isBroadcast"
        variant="toggle"
        :align-right="true"
        :checked="state.allowAddingOptions"
        :disabled="state.hasCorrectAnswer || !state.showWhoVoted"
        @change="model.toggle('allowAddingOptions')"
      )
        span
          strong {{ t('NewPoll.AllowAddingOptions') }}
          small {{ t('NewPoll.AllowAddingOptionsSubtitle') }}
      Checkbox.create-poll__setting(
        variant="toggle"
        :align-right="true"
        :checked="state.allowRevoting"
        :disabled="state.hasCorrectAnswer"
        @change="model.toggle('allowRevoting')"
      )
        span
          strong {{ t('NewPoll.AllowRevoting') }}
          small {{ t('NewPoll.AllowRevotingSubtitle') }}
      Checkbox.create-poll__setting(
        variant="toggle"
        :align-right="true"
        :checked="state.shuffleOptions"
        @change="model.toggle('shuffleOptions')"
      )
        span
          strong {{ t('NewPoll.ShuffleOptions') }}
          small {{ t('NewPoll.ShuffleOptionsSubtitle') }}
      Checkbox.create-poll__setting(
        variant="toggle"
        :align-right="true"
        input-test-id="poll-quiz"
        :checked="state.hasCorrectAnswer"
        @change="model.toggle('hasCorrectAnswer')"
      )
        span
          strong {{ t('NewPoll.SetCorrectAnswer') }}
          small {{ t(state.allowMultipleAnswers ? 'NewPoll.SetMultipleCorrectAnswerSubtitle' : 'NewPoll.SetCorrectAnswerSubtitle') }}
      template(v-if="model.isBroadcast")
        Checkbox.create-poll__setting(
          variant="toggle"
          :align-right="true"
          :checked="state.restrictToSubscribers"
          @change="model.toggle('restrictToSubscribers')"
        )
          span
            strong {{ t('NewPoll.RestrictToSubscribers') }}
            small {{ t('NewPoll.RestrictToSubscribersSubtitle') }}
        Checkbox.create-poll__setting(
          variant="toggle"
          :align-right="true"
          :checked="state.limitByCountry"
          @change="model.toggle('limitByCountry')"
        )
          span
            strong {{ t('NewPoll.LimitByCountry') }}
            small {{ t('NewPoll.LimitByCountrySubtitle') }}
        Button.create-poll__subrow(v-if="state.limitByCountry" ref="countries" variant="subtle" size="md" full-width @click="poll.openCountries()")
          span {{ t('NewPoll.AllowedCountries') }}
          strong {{ countryLabel }}
      Checkbox.create-poll__setting(
        variant="toggle"
        :align-right="true"
        :checked="state.durationLimited"
        @change="model.toggle('durationLimited')"
      )
        span
          strong {{ t('NewPoll.LimitDuration') }}
          small {{ t('NewPoll.LimitDurationSubtitle') }}
      .create-poll__duration(v-if="state.durationLimited")
        .create-poll__duration-row
          span {{ t('NewPoll.PollDuration') }}
          Select(
            select-test-id="poll-duration"
            :model-value="state.timeLimit?.type === 'duration' ? state.timeLimit.duration : 'custom'"
            :options="pollDurationOptions"
            :aria-label="t('NewPoll.PollDuration')"
            compact
            @select="setDuration"
          )
        Checkbox.create-poll__setting(
          variant="toggle"
          :align-right="true"
          :checked="state.hideResults"
          @change="model.toggle('hideResults')"
        )
          span
            strong {{ t('NewPoll.HideResults') }}
            small {{ t('NewPoll.HideResultsSubtitle') }}
      .create-poll__quiz(v-if="state.hasCorrectAnswer")
        .create-poll__field-row
          label.create-poll__field
            span {{ t('NewPoll.Explanation.Placeholder') }}
            PollRichInput(
              :formatting="true"
              :label="t('NewPoll.Explanation.Placeholder')"
              :max-length="model.limits.maxExplanationLength"
              :multiline="true"
              :placeholder-key="'NewPoll.Explanation.Placeholder'"
              :value="state.explanation"
              @change="(value, entities) => updateText('explanation', value, entities)"
            )
            small {{ state.explanation.length }}/{{ model.limits.maxExplanationLength }}
          CreatePollMediaAttachment(
            v-if="poll.supportedFor('explanation').length"
            :attachment="state.explanationAttachment"
            :managers="poll.managers"
            :on-attach="(attachment) => setAttachment('explanation', attachment)"
            :select-media="popupProps.selectMedia"
            :supported-media-types="poll.supportedFor('explanation')"
          )
        p.create-poll__caption {{ t('AddAnExplanationInfo') }}
    StateBlock(v-if="validationMessage()" kind="error" compact :message="validationMessage()")
</template>

<style scoped lang="scss">
@use 'responsive-breakpoints' as bp;
.create-poll {
  display: flex;
  width: min(var(--ds-size-420), calc(100vw - var(--ds-space-8)));
  max-width: 100%;
  box-sizing: border-box;
  max-height: min(var(--ds-size-800), calc(100vh - var(--ds-space-8)));
  flex-direction: column;
}

.create-poll__header {
  display: grid;
  min-height: var(--ds-space-16);
  padding: var(--ds-space-3) var(--ds-space-4);
  align-items: center;
  grid-template-columns: var(--ds-space-10) 1fr auto;
  gap: var(--ds-space-2);
  border-bottom: var(--ds-border);
}

.create-poll__title {
  margin: 0;
  font-size: var(--type-heading-size);
}

.create-poll__submit {
  min-width: var(--ds-size-80);
  border-radius: var(--ds-radius-xl);
}

.create-poll__body {
  overflow: auto;
  overscroll-behavior: contain;
}

.create-poll__section {
  display: grid;
  padding: var(--ds-space-4);
  gap: var(--ds-space-3);
  border-bottom: var(--ds-border);
}

.create-poll__section-header {
  padding: 0;
}

.create-poll__field,
.create-poll__field span,
.create-poll__setting span {
  display: grid;
  gap: var(--ds-space-1);
}

.create-poll__field {
  min-width: 0;
  flex: 1;
  color: var(--secondary-text-color);
}

.create-poll__field [aria-invalid="true"] {
  border-color: var(--danger-color);
}

.create-poll__field small,
.create-poll__caption {
  margin: 0;
  text-align: end;
  color: var(--secondary-text-color);
}

.create-poll__field-row,
.create-poll__option,
.create-poll__setting,
.create-poll__subrow,
.create-poll__duration-row {
  display: flex;
  align-items: center;
  gap: var(--ds-space-2);
}

.create-poll__correct {
  min-height: auto;
  padding: 0;
}

.create-poll__reorder {
  display: grid;
  gap: var(--ds-space-0-5);
}

.create-poll__reorder-btn {
  width: var(--ds-space-6);
  height: var(--ds-space-5);
  min-height: var(--ds-space-5);
  padding: 0;
  border: var(--ds-border);
  border-radius: var(--ds-radius-xs);
  line-height: var(--ds-leading-none);
}

.create-poll__setting,
.create-poll__subrow {
  min-height: var(--ds-space-14);
  justify-content: space-between;
}

.create-poll__setting > span {
  flex: 1;
}

.create-poll__setting small {
  color: var(--secondary-text-color);
}

.create-poll__setting.is-disabled {
  opacity: var(--ds-opacity-half);
}

.create-poll__subrow {
  width: 100%;
  padding: var(--ds-space-2) 0;
  color: inherit;
  text-align: start;
}

.create-poll__subrow :deep(.ds-button__label) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: var(--ds-space-2);
}

.create-poll__duration,
.create-poll__quiz {
  display: grid;
  padding-inline-start: var(--ds-space-3);
  gap: var(--ds-space-3);
  border-inline-start: var(--ds-border-primary);
}

.create-poll__duration-row {
  justify-content: space-between;
}

@media (max-width: bp.$mobile-max) {
  .create-poll {
    width: calc(100vw - var(--ds-space-8));
    max-height: calc(100dvh - var(--ds-space-8));
  }

  .create-poll__header {
    position: sticky;
    z-index: 3;
    top: 0;
    background: var(--surface-color, var(--background-color));
  }
}

@media (min-width: bp.$mobile-min) and (max-width: bp.$desktop-sm) {
  .create-poll {
    width: min(var(--ds-size-512), calc(100vw - var(--ds-space-12)));
  }
}
</style>
