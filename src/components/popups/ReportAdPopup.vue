<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import {getMiddleware} from '@helpers/middleware';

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

const closeIcon = getIconContent('close');
const backIcon = getIconContent('left');
const nextIcon = getIconContent('next');

function t(key) {
  languageVersion.value;
  return i18nAdapter.t(key);
}

const currentSection = computed(() => sections.value[sections.value.length - 1]);
const canGoBack = computed(() => sections.value.length > 1);
const isComment = computed(() => currentSection.value?.result?._ === 'reportResultAddComment');
const title = computed(() => t(props.type === 'ad' ? 'ReportAd' : 'ReportChat'));
const sendLabel = computed(() => t('Report2Send'));
const commentPlaceholder = computed(() => {
  const isOptional = !!currentSection.value?.result?.pFlags?.optional;
  return t(isOptional ? 'Report2CommentOptional' : 'Report2Comment');
});
const captionText = computed(() => {
  if(props.type === 'ad') return t('ReportAdLearnMore');
  if(isComment.value) return t('ReportInfo');
  return '';
});
const isSendDisabled = computed(() => {
  if(submitting.value) return true;
  const isOptional = !!currentSection.value?.result?.pFlags?.optional;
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
  button.btn-icon.popup-close(
    type="button"
    :aria-label="canGoBack ? t('Back') : t('Close')"
    data-testid="report-ad-header-button"
    @click="goBackOrClose"
  )
    span.tgico(aria-hidden="true") {{ canGoBack ? backIcon : closeIcon }}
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
          button.row.row-clickable.hover-effect.popup-report-ad-option-row(
            v-for="(option, index) in (currentSection.result.options || [])"
            :key="index"
            type="button"
            :disabled="loadingOption"
            :data-testid="`report-ad-option-${index}`"
            @click="selectOption(option)"
          )
            .row-title {{ option.text }}
            .row-right
              span.tgico.popup-report-ad-option-arrow-icon(aria-hidden="true") {{ nextIcon }}
        .popup-report-ad-comment(v-else="")
          .media-sticker-wrapper(ref="stickerHostRef" aria-hidden="true")
          textarea.input-field-input.popup-report-ad-comment-input(
            v-model="commentText"
            :placeholder="commentPlaceholder"
            :disabled="submitting"
            maxlength="512"
            rows="3"
            data-testid="report-ad-comment-input"
          )
          button.btn-primary.btn-color-primary.popup-report-ad-send-button(
            type="button"
            :disabled="isSendDisabled"
            data-testid="report-ad-send-button"
            @click="submitComment"
          ) {{ sendLabel }}
        .sidebar-left-section-caption(v-if="captionText") {{ captionText }}
</template>

<style lang="scss">
.popup-report-ad-option-row {
  width: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: start;
}

.popup-report-ad-comment {
  display: grid;
  gap: var(--ds-space-3);
  padding: 0 var(--ds-space-4);
}

.popup-report-ad-comment-input {
  width: 100%;
  padding: var(--ds-space-3);
  border: 1px solid var(--border-color);
  border-radius: var(--ds-radius-md-lg);
  background: var(--surface-color);
  color: var(--primary-text-color);
  font: inherit;
  resize: vertical;
}
</style>
