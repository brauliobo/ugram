<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import I18n from '@lib/langPack';
import {bindActiveWindowListener, getAppWindow} from '@helpers/appWindow';
import {observeResize} from '@components/resizeObserver';
import {getMiddleware} from '@helpers/middleware';
import styles from './chatComposerControls.module.scss';

const props = defineProps({
  renderSelectedEffect: {type: Function, required: true},
  showEmoji: {type: Boolean, default: true}
});

const root = ref();
const content = ref();
const attach = ref();
const emoji = ref();
const sendContainer = ref();
const send = ref();
const selectedEffectContainer = ref();
const languageVersion = ref(0);
const aiContainerHeight = ref(0);
const selectedEffect = ref();
const state = reactive({
  attachmentEditing: false,
  attachmentLoading: false,
  attachmentProgress: undefined,
  attachmentCancel: undefined,
  emojiDisabled: false,
  emojiOpen: false,
  sendDisabled: false,
  sendMode: 'record',
  aiEditorEnabled: false,
  aiEditorMessageCount: 0,
  aiEditorContainerInited: false,
  aiEditorClick: undefined,
  aiEditorPending: false,
  responsiveTarget: undefined
});
let unsubscribeLanguage;
let unsubscribeResize;
let unsubscribeViewport;
let selectedEffectDispose;
let selectedEffectPendingRender;
let selectedEffectVersion = 0;

const icons = Object.fromEntries([
  'attach',
  'attach_edit',
  'close',
  'smile',
  'keyboard',
  'logo',
  'schedule',
  'check',
  'microphone_filled',
  'recordround',
  'forward_filled',
  'ai_letters',
  'ai_star1',
  'ai_star2'
].map((name) => [name, getIconContent(name)]));

const attachmentIcon = computed(() => state.attachmentEditing ? icons.attach_edit : icons.attach);
const emojiIcon = computed(() => state.emojiOpen ? icons.keyboard : icons.smile);
const attachmentLabel = computed(() => {
  languageVersion.value;
  return I18n.format(state.attachmentLoading ? 'Chat.Input.Attach.CancelLoading' : 'Chat.Input.Attach', true);
});
const emojiLabel = computed(() => {
  languageVersion.value;
  return I18n.format('Emoji', true);
});
const sendLabel = computed(() => {
  languageVersion.value;
  const key = {
    edit: 'Edit',
    forward: 'Forward',
    record: 'Chat.Input.Record.Voice',
    'record-video': 'Chat.Input.Record.Video',
    schedule: 'Chat.Send.ScheduledMessage',
    send: 'SendMessage'
  }[state.sendMode];
  return I18n.format(key, true);
});
const normalizedProgress = computed(() => Math.max(0, Math.min(1, state.attachmentProgress ?? 0)));
const showAiEditor = computed(() => state.aiEditorEnabled &&
  state.aiEditorContainerInited &&
  state.aiEditorMessageCount === 1 &&
  aiContainerHeight.value >= 72);

function setAttachmentState(next) {
  if(Object.hasOwn(next, 'isEditing')) {
    state.attachmentEditing = !!next.isEditing;
  }
  if(Object.hasOwn(next, 'isLoading')) {
    state.attachmentLoading = !!next.isLoading;
  }
  if(Object.hasOwn(next, 'loadingProgress')) {
    state.attachmentProgress = next.loadingProgress;
  }
  if(Object.hasOwn(next, 'onCancel')) {
    state.attachmentCancel = next.onCancel;
  }
}

function setDisabledState(next) {
  if(Object.hasOwn(next, 'emoji')) {
    state.emojiDisabled = !!next.emoji;
  }
  if(Object.hasOwn(next, 'send')) {
    state.sendDisabled = !!next.send;
  }
}

function setEmojiOpen(open) {
  state.emojiOpen = !!open;
}

function setSendMode(mode) {
  state.sendMode = mode;
}

function configureAiEditor({container, onClick}) {
  unsubscribeResize?.();
  state.aiEditorEnabled = true;
  state.aiEditorClick = onClick;
  unsubscribeResize = observeResize(container, (entry) => {
    aiContainerHeight.value = entry.contentRect.height;
  });
}

function setAiEditorState({messageCount, containerInited}) {
  if(messageCount !== undefined) {
    state.aiEditorMessageCount = messageCount;
  }
  if(containerInited !== undefined) {
    state.aiEditorContainerInited = containerInited;
  }
}

function setResponsiveTarget(target) {
  state.responsiveTarget = target;
  updateResponsiveTarget();
}

function updateResponsiveTarget() {
  const win = getAppWindow();
  const shouldBeTop = win.innerHeight >= 570 && win.innerWidth > 600;
  state.responsiveTarget?.classList.toggle('is-under', !shouldBeTop);
}

function getSelectedEffect() {
  return selectedEffect.value;
}

function setSelectedEffect(effect) {
  if(Object.is(selectedEffect.value, effect)) {
    return;
  }

  selectedEffectVersion++;
  invalidateSelectedEffectRender();
  selectedEffect.value = effect;
}

function invalidateSelectedEffectRender() {
  const render = selectedEffectPendingRender;
  selectedEffectPendingRender = undefined;
  render?.middlewareHelper.destroy();
}

function isSelectedEffectRenderCurrent(render) {
  return render.version === selectedEffectVersion && selectedEffectPendingRender === render;
}

function onAiEditorClick(event) {
  if(state.aiEditorPending) {
    return;
  }

  const result = state.aiEditorClick?.(event);
  if(!(result instanceof Promise)) {
    return result;
  }

  state.aiEditorPending = true;
  return result.finally(() => {
    state.aiEditorPending = false;
  });
}

function onAttachmentClick(event) {
  if(!state.attachmentLoading) {
    return;
  }
  event.preventDefault();
  event.stopImmediatePropagation();
  state.attachmentCancel?.();
}

function getElements() {
  return {
    root: root.value,
    content: content.value,
    attach: attach.value,
    emoji: emoji.value,
    sendContainer: sendContainer.value,
    send: send.value
  };
}

onMounted(() => {
  unsubscribeLanguage = I18n.subscribe(() => languageVersion.value++);
  unsubscribeViewport = bindActiveWindowListener((win) => win, 'resize', updateResponsiveTarget);
});
onBeforeUnmount(() => {
  selectedEffectVersion++;
  unsubscribeLanguage?.();
  unsubscribeResize?.();
  unsubscribeViewport?.();
  invalidateSelectedEffectRender();
  selectedEffectDispose?.();
});

watch(selectedEffect, async(effect) => {
  const version = selectedEffectVersion;
  if(!effect) {
    selectedEffectDispose?.();
    selectedEffectDispose = undefined;
    selectedEffectContainer.value?.replaceChildren();
    return;
  }

  const middlewareHelper = getMiddleware();
  const render = {middlewareHelper, version};
  selectedEffectPendingRender = render;
  let element;
  try {
    element = await props.renderSelectedEffect(effect, middlewareHelper.get());
  } catch(error) {
    if(selectedEffectPendingRender === render) {
      selectedEffectPendingRender = undefined;
    }
    middlewareHelper.destroy();
    throw error;
  }
  if(!isSelectedEffectRenderCurrent(render)) {
    middlewareHelper.destroy();
    return;
  }
  if(!element) {
    selectedEffectPendingRender = undefined;
    middlewareHelper.destroy();
    selectedEffectDispose?.();
    selectedEffectDispose = undefined;
    selectedEffectContainer.value?.replaceChildren();
    return;
  }

  await nextTick();
  if(!isSelectedEffectRenderCurrent(render)) {
    middlewareHelper.destroy();
    return;
  }
  selectedEffectPendingRender = undefined;
  selectedEffectDispose?.();
  selectedEffectDispose = () => middlewareHelper.destroy();
  selectedEffectContainer.value?.replaceChildren(element);
});

defineExpose({
  configureAiEditor,
  getElements,
  getSelectedEffect,
  setAiEditorState,
  setAttachmentState,
  setDisabledState,
  setEmojiOpen,
  setResponsiveTarget,
  setSelectedEffect,
  setSendMode
});
</script>

<template lang="pug">
div.new-message-wrapper.rows-wrapper-row(ref="root" data-testid="chat-composer-row" :class="styles.row")
  button.btn-menu-toggle.btn-icon.attach-file(
    ref="attach"
    type="button"
    data-testid="chat-composer-attach"
    :class="[styles.control, styles.attachment, {[styles.loading]: state.attachmentLoading}]"
    :aria-label="attachmentLabel"
    :aria-busy="state.attachmentLoading"
    :aria-disabled="state.attachmentLoading"
    @click.capture="onAttachmentClick"
  )
    span.button-icon.tgico(v-if="!state.attachmentLoading" aria-hidden="true") {{ attachmentIcon }}
    span.button-icon.tgico(v-else aria-hidden="true") {{ icons.close }}
    svg(
      v-if="state.attachmentLoading"
      :class="styles.loader"
      viewBox="0 0 44 44"
      role="progressbar"
      aria-hidden="true"
      :aria-valuenow="Math.round(normalizedProgress * 100)"
      aria-valuemin="0"
      aria-valuemax="100"
    )
      circle(cx="22" cy="22" r="18" fill="none" stroke="currentColor" stroke-width="3" opacity=".2")
      circle(
        cx="22"
        cy="22"
        r="18"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        :stroke-dasharray="`${normalizedProgress * 113.1} 113.1`"
      )
  span(ref="content" :class="styles.content")
  button.btn-icon.toggle-emoticons(
    v-if="showEmoji"
    ref="emoji"
    type="button"
    data-testid="chat-composer-emoji"
    :class="[styles.control, {active: state.emojiOpen}]"
    :disabled="state.emojiDisabled"
    :aria-disabled="state.emojiDisabled"
    :aria-expanded="state.emojiOpen"
    :aria-label="emojiLabel"
  )
    span.button-icon.tgico(aria-hidden="true") {{ emojiIcon }}
  button.chat-input-ai-editor-button.btn-icon(
    v-if="showAiEditor"
    type="button"
    data-testid="chat-composer-ai-editor"
    aria-label="AI editor"
    :disabled="state.aiEditorPending"
    :aria-disabled="state.aiEditorPending"
    @click="onAiEditorClick"
  )
    span.overlayed-icon.chat-input-ai-editor-button__icon(aria-hidden="true")
      span.tgico {{ icons.ai_letters }}
      span.tgico.overlayed-icon__floating-icon.chat-input-ai-editor-button__star-1 {{ icons.ai_star1 }}
      span.tgico.overlayed-icon__floating-icon.chat-input-ai-editor-button__star-2 {{ icons.ai_star2 }}
  div.btn-send-container(ref="sendContainer" data-testid="chat-composer-send-container")
    div.btn-send-effect-container(
      ref="selectedEffectContainer"
      data-testid="chat-composer-selected-effect"
      :class="{'is-visible': !!selectedEffect}"
    )
    button.btn-icon.btn-circle.btn-send.animated-button-icon(
      ref="send"
      type="button"
      data-testid="chat-composer-send"
      :class="[styles.control, state.sendMode, {disabled: state.sendDisabled}]"
      :disabled="state.sendDisabled"
      :aria-disabled="state.sendDisabled"
      :aria-label="sendLabel"
      :data-mode="state.sendMode"
    )
      span.animated-button-icon-icon.btn-send-icon-send.tgico(aria-hidden="true") {{ icons.logo }}
      span.animated-button-icon-icon.btn-send-icon-schedule.tgico(aria-hidden="true") {{ icons.schedule }}
      span.animated-button-icon-icon.btn-send-icon-edit.tgico(aria-hidden="true") {{ icons.check }}
      span.animated-button-icon-icon.btn-send-icon-record.tgico(aria-hidden="true") {{ icons.microphone_filled }}
      span.animated-button-icon-icon.btn-send-icon-record-video.tgico(aria-hidden="true") {{ icons.recordround }}
      span.animated-button-icon-icon.btn-send-icon-forward.tgico(aria-hidden="true") {{ icons.forward_filled }}
</template>
