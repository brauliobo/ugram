<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import backend from '@backend';
import {ReportResultKind} from '@backend/model';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import {getMiddleware} from '@helpers/middleware';
import Textarea from '@/vue/common/inputs/Textarea.vue';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';

const STICKER_EMOJI = '👮‍♀️';

const props = defineProps({
  type: {type: String, required: true},
  initialResult: {type: Object, required: true},
  report: {type: Function, required: true},
  getTerminalState: {type: Function, required: true},
  onFinish: {type: Function, required: true},
  onError: {type: Function, required: true},
  onClose: {type: Function, required: true}
});

const i18nAdapter = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const middlewareHelper = getMiddleware();
const languageVersion = ref(0);
const sections = ref([{result: props.initialResult, prevText: ''}]);
const commentText = ref('');
const loadingOption = ref(false);
const submitting = ref(false);
const stickerHostRef = ref(null);

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const currentSection = computed(() => sections.value[sections.value.length - 1]);
const canGoBack = computed(() => sections.value.length > 1);
const isComment = computed(() => backend.model.message.reportResultKind(currentSection.value?.result) === ReportResultKind.ADD_COMMENT);
const title = computed(() => t(props.type === 'ad' ? 'ReportAd' : 'ReportChat'));
const sendLabel = computed(() => t('Report2Send'));
const commentPlaceholder = computed(() => {
  const isOptional = backend.model.message.isReportOptionOptional(currentSection.value?.result);
  return t(isOptional ? 'Report2CommentOptional' : 'Report2Comment');
});
const captionText = computed(() => {
  if(props.type === 'ad') return t('ReportAdLearnMore');
  if(isComment.value) return t('ReportInfo');
  return '';
});
const isSendDisabled = computed(() => {
  if(submitting.value) return true;
  const isOptional = backend.model.message.isReportOptionOptional(currentSection.value?.result);
  return !isOptional && !commentText.value.trim();
});

async function mountCommentSticker() {
  await nextTick();
  if(!isComment.value || !stickerHostRef.value) return;
  stickerHostRef.value.replaceChildren();
  await wrapStickerEmoji({
    div: stickerHostRef.value,
    emoji: STICKER_EMOJI,
    width: 130,
    height: 130,
    middleware: middlewareHelper.get()
  }).then((res) => res?.render).catch(() => undefined);
}

async function selectOption(option) {
  if(loadingOption.value) return;
  loadingOption.value = true;
  try {
    const nextResult = await props.report(option.option);
    if(!nextResult) return;
    const terminal = props.getTerminalState(nextResult);
    if(terminal) {
      props.onClose();
      props.onFinish(terminal.hasReported);
      return;
    }
    commentText.value = '';
    sections.value = [...sections.value, {result: nextResult, prevText: option.text || ''}];
  } catch(err) {
    if(props.onError(err, option.option)) {
      props.onClose();
    }
  } finally {
    loadingOption.value = false;
  }
}

async function submitComment() {
  if(isSendDisabled.value) return;
  const section = currentSection.value;
  submitting.value = true;
  try {
    await props.report(section.result.option, commentText.value);
    props.onClose();
    props.onFinish(true);
  } catch(err) {
    if(props.onError(err, section.result.option, commentText.value)) {
      props.onClose();
      return;
    }
    submitting.value = false;
  }
}

function goBackOrClose() {
  if(canGoBack.value) {
    commentText.value = '';
    sections.value = sections.value.slice(0, -1);
    return;
  }
  props.onClose();
}

watch(isComment, (commentMode) => {
  if(commentMode) {
    void mountCommentSticker();
  }
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(() => {
  if(isComment.value) {
    void mountCommentSticker();
  }
});

onBeforeUnmount(() => {
  middlewareHelper.destroy();
  lifecycle.dispose();
});
</script>

<template lang="pug">
.popup-header
  Button.popup-close(
    variant="subtle"
    size="md"
    :icon="canGoBack ? 'left' : 'close'"
    icon-only
    :aria-label="canGoBack ? t('Back') : t('Close')"
    test-id="report-ad-header-button"
    @click="goBackOrClose"
  )
  .popup-title
    .popup-report-ad-header-rows
      .popup-report-ad-header-title {{ title }}
      .popup-report-ad-header-subtitle(v-if="canGoBack && currentSection.prevText") {{ currentSection.prevText }}
.popup-body(data-testid="report-ad-popup-content")
  .popup-report-ad-tab
    .sidebar-left-section.no-shadow.no-delimiter
      .sidebar-left-section-content
        .sidebar-left-section-name(v-if="currentSection.result.title") {{ currentSection.result.title }}
        .popup-report-ad-tab-options(v-if="!isComment")
          Button.row.row-clickable.hover-effect.popup-report-ad-option-row(
            v-for="(option, index) in (currentSection.result.options || [])"
            :key="`${currentSection.result.title || ''}:${option.text || ''}:${option.option ? Array.from(option.option).join(',') : index}`"
            variant="subtle"
            full-width
            :disabled="loadingOption"
            :test-id="`report-ad-option-${index}`"
            @click="selectOption(option)"
          )
            .row-title {{ option.text }}
            .row-right
              Icon.popup-report-ad-option-arrow-icon(name="next" size="md")
        .popup-report-ad-comment(v-else="")
          .media-sticker-wrapper(ref="stickerHostRef" aria-hidden="true")
          Textarea(
            v-model="commentText"
            :placeholder="commentPlaceholder"
            :disabled="submitting"
            :maxlength="512"
            :rows="3"
            input-test-id="report-ad-comment-input"
            variant="plain"
          )
          Button.popup-report-ad-send-button(
            variant="primary"
            size="lg"
            full-width
            :disabled="isSendDisabled"
            test-id="report-ad-send-button"
            @click="submitComment"
          ) {{ sendLabel }}
        .sidebar-left-section-caption(v-if="captionText") {{ captionText }}
</template>

<style lang="scss">
@use "@/scss/shared" as *;

.popup-report-ad {
  $parent: ".popup";

  #{$parent} {
    &-header {
      margin: 0;
      // margin-inline-start: .5rem;
      padding-bottom: var(--ds-space-2);

      .transition {
        height: var(--ds-space-12);

        &-item {
          display: flex;
          justify-content: center;
          flex-direction: column;
        }
      }
    }

    &-container {
      max-height: calc(var(--100vh) - var(--ds-size-80));
      padding-bottom: 0;
      padding-top: var(--ds-space-2);
    }

    &-body {
      margin: 0 calc(var(--ds-space-4) * -1);
    }

    &-close {
      margin-inline-end: var(--ds-space-4);
    }

    &-title {
      overflow: unset;
    }
  }

  &-header {
    &-title {
      font-size: var(--type-body-size);
      line-height: var(--ds-leading-relaxed);
    }

    &-subtitle {
      font-size: var(--type-secondary-size);
      line-height: var(--type-secondary-leading);
      color: var(--secondary-text-color);
      font-weight: var(--font-weight-normal);
    }
  }

  &-tab {
    width: var(--ds-size-360);
    background-color: var(--surface-color) !important;
    padding-bottom: var(--ds-space-4);

    .sidebar-left-section {
      padding-top: 0 !important;
    }

    &-options {
      @include animation-level(2) {
        transition: height var(--transition-standard-in);
      }
    }

    // &.from &-options {
    //   height: 0px !important;
    // }
  }

  &-comment-caption {
    margin-top: calc(var(--ds-space-16) * -1) !important;
  }

  // .scrollable-y {
  //   border: none !important;
  // }

  .row-right {
    display: flex;
    font-size: var(--ds-text-3xl);
    color: var(--secondary-color);
    margin-inline-end: calc(var(--ds-space-3) * -1);
    // margin-inline-start: .125rem;
  }

  .sidebar-left-section-caption {
    font-size: var(--ds-text-xl);
  }

  .media-sticker-wrapper {
    width: var(--ds-size-128);
    height: var(--ds-size-128);
    position: relative;
    margin: 0 auto;
  }

  .input-field {
    margin: var(--ds-space-4) var(--ds-space-2) 0;
  }

  &-send-button {
    margin: var(--ds-space-4) var(--ds-space-4) 0;
    width: auto;
    text-transform: uppercase;
  }
}

.popup-report-ad-option-row {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: start;

  .ds-button__label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
  }
}

.popup-report-ad-comment {
  display: grid;
  gap: var(--ds-space-3);
  padding: 0 var(--ds-space-4);
}
</style>
