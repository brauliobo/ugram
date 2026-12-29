<script setup vapor>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';
import {getIconContent} from '@components/icon';
import {copyTextToClipboard} from '@helpers/clipboard';
import prepareTextWithEntitiesForCopying from '@helpers/prepareTextWithEntitiesForCopying';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import CreatorLink from '@components/popups/aiEditorPopup/CreatorLink.vue';
import CustomEmoji from '@components/popups/aiEditorPopup/CustomEmoji.vue';
import RichTextHost from '@components/popups/aiEditorPopup/RichTextHost.vue';
import SelectedEffectHost from '@components/popups/aiEditorPopup/SelectedEffectHost.vue';
import {
  confirmDeleteTone,
  getAiEditorLimits,
  shareTone,
  showPremiumFlood,
  showToneError
} from '@components/popups/aiEditorPopup/controller';
import {getToneIdentity, isCreatedTone} from '@components/popups/aiEditorPopup/model';
import styles from '@components/popups/aiEditorPopup/bodyContent.module.scss';
import popupStyles from '@components/popups/aiEditorPopup/aiEditorPopup.module.scss';
import previewStyles from '@components/popups/previewCard/previewCard.module.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const options = props.popupProps.options;
const model = props.popupProps.model;
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = shallowRef(model.getSnapshot());
const limits = shallowRef({saved: 5});
const menuTone = shallowRef();
const effect = shallowRef();
const sendButton = shallowRef();
const sendWrapper = shallowRef();
let unsubscribe;
let sendMenu;
const titleId = computed(() => `${props.controller.getSnapshot().testId}-title`);
const tabs = [
  {key: 'translate', label: 'Translate', icon: 'premium_translate'},
  {key: 'style', label: 'AiEditor.Style', icon: 'edit_stars'},
  {key: 'fix', label: 'AiEditor.Fix', icon: 'search_check'}
];

const resultText = computed(() => snapshot.value.result?.resultText);
const renderedResult = computed(() => snapshot.value.activeTab === 'fix' ?
  (snapshot.value.result?.diffText || resultText.value) : resultText.value);
const savedTones = computed(() => snapshot.value.tones.filter(isCreatedTone).length);
const selectedAuthorId = computed(() => {
  const tone = snapshot.value.selectedTone;
  const peerId = tone?._ === 'aiComposeTone' ? tone.author_id?.toPeerId() : undefined;
  return peerId !== props.popupProps.myId ? peerId : undefined;
});

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function resultTitle() {
  if(snapshot.value.activeTab === 'translate') {
    return `${t('AiEditor.TranslateTo')} ${t(`Language.${snapshot.value.language}`)}`;
  }
  return t('AiEditor.Result');
}

function close() {
  props.controller.requestClose();
}

function apply() {
  if(!resultText.value) return;
  options.onApply(resultText.value);
  close();
}

function send(sendOptions = {}) {
  if(!resultText.value || !options.onSend) return;
  options.onSend(resultText.value, {...sendOptions, effect: effect.value});
  close();
}

async function openScheduleAndSend() {
  const {default: showScheduleSendingPopup} = await import('@components/popups/scheduleSendingPopup');
  showScheduleSendingPopup({
    canSendWhenOnline: await options.canSendWhenOnline?.(),
    onPick: (scheduleDate, scheduleRepeatPeriod) => send({scheduleDate, scheduleRepeatPeriod})
  });
}

function sendDefault() {
  if(options.isScheduled) void openScheduleAndSend();
  else send();
}

async function copyResult() {
  if(!resultText.value) return;
  const {text, html} = prepareTextWithEntitiesForCopying(resultText.value);
  const {toastNew} = await import('@components/toast');
  try {
    await copyTextToClipboard(text, html, {rethrow: true});
    toastNew({langPackKey: 'TextCopied'});
  } catch(_) {
    toastNew({langPackKey: 'TextCopyFailed'});
  }
}

async function chooseLanguage() {
  try {
    const {pickLanguage} = await import('@components/chat/translationPicker');
    await model.setLanguage(await pickLanguage(false));
  } catch(_) {
    // Closing the picker is a normal cancellation.
  }
}

async function createTone() {
  const {default: showCreateTonePopup} = await import('@components/popups/aiEditorPopup/createTonePopup');
  showCreateTonePopup({
    managers: props.controller.managers,
    onSubmit: async(payload) => {
      const tone = await props.controller.managers.aiTonesManager.createTone(payload);
      model.addTone(tone);
    }
  });
}

async function editTone(tone) {
  menuTone.value = undefined;
  const {default: showCreateTonePopup} = await import('@components/popups/aiEditorPopup/createTonePopup');
  showCreateTonePopup({
    initialValues: {
      title: tone.title,
      emojiId: tone.emoji_id,
      prompt: tone.prompt,
      displayAuthor: !!tone.author_id
    },
    titleLangKey: 'AiEditor.NewStyle.TitleEdit',
    submitLangKey: 'Save',
    errorLangKey: 'AiEditor.NewStyle.ErrorEdit',
    onSubmit: async(payload) => {
      const updated = await props.controller.managers.aiTonesManager.editTone({
        toneId: tone.id.toString(),
        ...payload
      });
      if(updated) model.replaceTone(updated);
    }
  });
}

async function removeTone(tone) {
  menuTone.value = undefined;
  const isSaved = !tone.pFlags.creator;
  try {
    if(isSaved) await props.controller.managers.aiTonesManager.removeSavedTone(tone.id);
    else {
      try {
        await confirmDeleteTone();
      } catch(_) {
        return;
      }
      await props.controller.managers.aiTonesManager.deleteTone(tone.id.toString());
    }
    model.removeTone(tone);
  } catch(_) {
    showToneError('AiEditor.StyleRemoveError');
  }
}

function openCreator() {
  close();
}

onMounted(async() => {
  unsubscribe = model.subscribe((value) => snapshot.value = value);
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  limits.value = await getAiEditorLimits(props.controller.managers);
  await nextTick();
  if(options.onSend && !options.isScheduled && sendButton.value) {
    const {default: SendContextMenu} = await import('@components/chat/sendContextMenu');
    sendMenu = new SendContextMenu({
      onSilentClick: () => send({silent: true}),
      onScheduleClick: openScheduleAndSend,
      onSendWhenOnlineClick: () => send({scheduleDate: SEND_WHEN_ONLINE_TIMESTAMP}),
      onOpen: () => !!resultText.value,
      openSide: 'top-left',
      onContextElement: sendButton.value,
      middleware: props.controller.middleware,
      canSendWhenOnline: options.canSendWhenOnline,
      onRef: (element) => sendWrapper.value?.append(element),
      withEffects: () => options.peerId.isUser() && options.peerId !== props.popupProps.myId,
      effect: () => effect.value,
      onEffect: (value) => effect.value = value
    });
    sendMenu.setPeerParams({peerId: options.peerId, isPaid: false});
  }
});

onBeforeUnmount(() => {
  unsubscribe?.();
  lifecycle.dispose();
  model.dispose();
});
</script>

<template lang="pug">
.ai-editor-popup-layout(:class="popupStyles.container" data-testid="ai-editor-popup-layout")
  header.ai-editor-popup-header(:class="popupStyles.header")
    button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="close")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    h2.popup-title(:id="titleId") {{ t('AiEditor.Title') }}
  main(:class="styles.bodyContent")
    nav(:class="[styles.padded, styles.tabs]" :aria-label="t('AiEditor.Title')")
      button(
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        :class="[styles.tab, {[styles.active]: snapshot.activeTab === tab.key}]"
        :data-testid="`ai-editor-tab-${tab.key}`"
        @click="model.selectTab(tab.key)"
      )
        span.tgico(:class="styles.tabIcon" aria-hidden="true") {{ getIconContent(tab.icon) }}
        span(:class="styles.tabLabel") {{ t(tab.label) }}

    .ai-editor-scrollable
      section(v-if="snapshot.activeTab === 'style'" data-testid="ai-editor-style-tab")
        .ai-editor-tone-strip(:class="styles.section")
          template(v-if="snapshot.tonesStatus === 'ready'")
            .ai-editor-tone-wrap(v-for="tone in snapshot.tones" :key="getToneIdentity(tone)")
              button(
                type="button"
                :class="[styles.tone, {[styles.active]: snapshot.selectedTone === tone}]"
                :aria-pressed="snapshot.selectedTone === tone"
                :data-testid="`ai-editor-tone-${getToneIdentity(tone)}`"
                @click="model.selectTone(tone)"
              )
                CustomEmoji(:controller="controller" :doc-id="tone.emoji_id" :class="styles.toneIcon")
                span(:class="styles.toneName") {{ tone.title }}
              button.ai-editor-tone-menu(
                v-if="isCreatedTone(tone)"
                type="button"
                :aria-label="t('More')"
                @click.stop="menuTone = menuTone === tone ? undefined : tone"
              ) {{ getIconContent('more') }}
              .ai-editor-tone-actions(v-if="menuTone === tone")
                button(v-if="tone.pFlags.creator" type="button" @click="editTone(tone)") {{ t('Edit') }}
                button(type="button" @click="shareTone(tone); menuTone = undefined") {{ t('Share') }}
                button.danger(type="button" @click="removeTone(tone)") {{ t(tone.pFlags.creator ? 'Delete' : 'Remove') }}
            button(
              v-if="savedTones < limits.saved"
              type="button"
              :class="styles.tone"
              data-testid="ai-editor-create-tone"
              @click="createTone"
            )
              span.tgico(:class="styles.toneIcon" aria-hidden="true") {{ getIconContent('edit_stars_add') }}
              span(:class="styles.toneName") {{ t('Create') }}
          .ai-editor-loading(v-else-if="snapshot.tonesStatus === 'loading'" role="status") {{ t('Loading') }}
          button.ai-editor-retry(v-else="" type="button" @click="model.retryTones()") {{ t('Retry') }}

        .ai-editor-preview(:class="styles.tabContent")
          .ai-editor-original-header
            span {{ t('AiEditor.Original') }}
            button.ai-editor-emojify(
              v-if="!snapshot.selectedTone"
              type="button"
              :aria-pressed="snapshot.emojify"
              @click="model.toggleEmojify()"
            ) {{ t('AiEditor.Emojify') }}
          RichTextHost(:controller="controller" :text="options.text")

      section(v-else="" :data-testid="`ai-editor-${snapshot.activeTab}-tab`" :class="[styles.tabContent, 'ai-editor-preview']")
        .ai-editor-original-header {{ t('AiEditor.Original') }}
        RichTextHost(:controller="controller" :text="options.text")

      template(v-if="snapshot.composeArgs")
        .ai-editor-divider(:class="previewStyles.divider")
        section.ai-editor-result(:class="styles.tabContent" aria-live="polite")
          .ai-editor-result-header
            button.ai-editor-result-title(
              v-if="snapshot.activeTab === 'translate'"
              type="button"
              @click="chooseLanguage"
            ) {{ resultTitle() }}
            span.ai-editor-result-title(v-else="") {{ resultTitle() }}
            button.ai-editor-copy(v-if="snapshot.composeStatus === 'ready'" type="button" :aria-label="t('Copy')" @click="copyResult")
              span.tgico(aria-hidden="true") {{ getIconContent('copy') }}
            button.ai-editor-emojify(
              v-if="snapshot.activeTab !== 'fix'"
              type="button"
              :aria-pressed="snapshot.emojify"
              @click="model.toggleEmojify()"
            ) {{ t('AiEditor.Emojify') }}
          .ai-editor-loading(v-if="snapshot.composeStatus === 'loading'" role="status") {{ t('Loading') }}
          RichTextHost(v-else-if="renderedResult" :controller="controller" :text="renderedResult")
          .ai-editor-error(v-else-if="snapshot.composeStatus === 'error'" role="alert")
            button(v-if="snapshot.composeError === 'premium-flood'" type="button" @click="showPremiumFlood") {{ t('AiEditor.PremiumFlood') }}
            span(v-else="") {{ t('AiEditor.ComposeError') }}
            button.ai-editor-retry(type="button" data-testid="ai-editor-compose-retry" @click="model.retryCompose()") {{ t('Retry') }}

      .ai-editor-creator(v-if="selectedAuthorId")
        span {{ t('AiEditor.StyleBy') }}
        CreatorLink(:controller="controller" :peer-id="selectedAuthorId" @open="openCreator")

    footer(:class="styles.footerButtons")
      button.btn.primary(:class="styles.applyButton" type="button" data-testid="ai-editor-apply" :disabled="!resultText" @click="apply") {{ t('Apply') }}
      .ai-editor-send-wrapper(v-if="options.onSend" ref="sendWrapper" :class="styles.sendButtonWrapper")
        button.btn.primary(
          ref="sendButton"
          :class="styles.sendButton"
          type="button"
          data-testid="ai-editor-send"
          :disabled="!resultText"
          @click="sendDefault"
        )
          span.tgico(:class="styles.sendButtonIcon" aria-hidden="true") {{ getIconContent('logo') }}
        SelectedEffectHost(
          v-if="!options.isScheduled"
          :controller="controller"
          :effect="effect"
          :renderer="options.renderSelectedEffect"
        )
</template>

<style lang="scss">
@use 'responsive-breakpoints' as bp;
.vue-popup-dialog.ai-editor-popup {
  .popup-container {
    max-height: min(var(--ds-size-800), 100%);
    padding: 0;
  }

  .popup-header { padding: var(--ds-space-3) var(--ds-space-5) var(--ds-space-2); }
}

.ai-editor-popup-layout {
  display: flex;
  flex-direction: column;
  max-height: inherit;
  overflow: hidden;
}

.ai-editor-popup-header {
  display: flex;
  align-items: center;
  min-height: var(--ds-space-16);
}

.ai-editor-scrollable {
  flex: 1;
  overflow: auto;
  padding: var(--ds-space-2) var(--ds-space-4);
}

.ai-editor-tone-strip {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ds-space-0-5);
  min-height: var(--ds-size-88);
  overflow: hidden;
  padding: var(--ds-space-1);
}

.ai-editor-tone-wrap { position: relative; }
.ai-editor-tone-menu {
  position: absolute;
  inset: var(--ds-space-1-5) var(--ds-space-1-5) auto auto;
  z-index: 1;
}
.ai-editor-tone-actions {
  position: absolute;
  z-index: 5;
  inset: var(--ds-space-8) 0 auto auto;
  display: grid;
  min-width: var(--ds-size-112);
  padding: var(--ds-space-1);
  border-radius: var(--ds-radius-lg);
  background: var(--background-color);
  box-shadow: 0 var(--ds-space-1) var(--ds-space-4) var(--ds-black-20);
}
.ai-editor-tone-actions button { padding: var(--ds-space-2); text-align: start; }
.ai-editor-preview { margin-top: var(--ds-space-4); padding: var(--ds-space-3) var(--ds-space-4); }
.ai-editor-original-header,
.ai-editor-result-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); font-weight: var(--font-weight-bold); }
.ai-editor-rich-text { max-height: var(--ds-size-240); overflow: auto; padding: var(--ds-space-3) 0; white-space: pre-wrap; word-break: break-word; }
.ai-editor-divider { margin: var(--ds-space-2) 0; }
.ai-editor-loading,
.ai-editor-error { padding: var(--ds-space-8) var(--ds-space-4); text-align: center; color: var(--secondary-text-color); }
.ai-editor-error { display: grid; gap: var(--ds-space-3); color: var(--danger-color); }
.ai-editor-retry,
.ai-editor-emojify,
.ai-editor-result-title,
.ai-editor-copy,
.ai-editor-creator-link { color: var(--primary-color); }
.ai-editor-creator { padding: var(--ds-space-3) var(--ds-space-4); text-align: center; color: var(--secondary-text-color); }
.ai-editor-send-wrapper { position: relative; }

@media (max-width: bp.$mobile-sm) {
  .vue-popup-dialog.ai-editor-popup {
    --popup-min-width: min(var(--ds-size-400), calc(100vw - var(--ds-space-4)));
    --popup-max-width: min(var(--ds-size-400), calc(100vw - var(--ds-space-4)));
  }
}
</style>
