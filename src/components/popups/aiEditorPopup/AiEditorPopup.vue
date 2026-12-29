<script setup>
import {computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@appManagers/constants';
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
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsPopupLayout from '@/vue/common/DsPopupLayout.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
DsPopupLayout.ai-editor-popup-layout(:scrollable="false" gap="xs" data-testid="ai-editor-popup-layout")
  template(#header="")
    header.ai-editor-popup-header
      button.popup-close.btn-icon(type="button" :aria-label="t('Close')" @click="close")
        DsIcon(name="close" size="lg")
      h2.popup-title(:id="titleId") {{ t('AiEditor.Title') }}
  main.ai-editor-body
    nav.ai-editor-tabs(:aria-label="t('AiEditor.Title')")
      button.ai-editor-tab(
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        :class="{'is-active': snapshot.activeTab === tab.key}"
        :data-testid="`ai-editor-tab-${tab.key}`"
        @click="model.selectTab(tab.key)"
      )
        DsIcon.ai-editor-tab-icon(:name="tab.icon" size="xl")
        span.ai-editor-tab-label {{ t(tab.label) }}

    .ai-editor-scrollable
      section(v-if="snapshot.activeTab === 'style'" data-testid="ai-editor-style-tab")
        DsSection.ai-editor-tone-card(variant="card" :padded="false")
          .ai-editor-tone-strip
            template(v-if="snapshot.tonesStatus === 'ready'")
              .ai-editor-tone-wrap(v-for="tone in snapshot.tones" :key="getToneIdentity(tone)")
                button.ai-editor-tone(
                  type="button"
                  :class="{'is-active': snapshot.selectedTone === tone}"
                  :aria-pressed="snapshot.selectedTone === tone"
                  :data-testid="`ai-editor-tone-${getToneIdentity(tone)}`"
                  @click="model.selectTone(tone)"
                )
                  CustomEmoji.ai-editor-tone-icon(:controller="controller" :doc-id="tone.emoji_id")
                  span.ai-editor-tone-name {{ tone.title }}
                button.ai-editor-tone-menu(
                  v-if="isCreatedTone(tone)"
                  type="button"
                  :aria-label="t('More')"
                  @click.stop="menuTone = menuTone === tone ? undefined : tone"
                )
                  DsIcon(name="more" size="sm")
                .ai-editor-tone-actions(v-if="menuTone === tone")
                  button(v-if="tone.pFlags.creator" type="button" @click="editTone(tone)") {{ t('Edit') }}
                  button(type="button" @click="shareTone(tone); menuTone = undefined") {{ t('Share') }}
                  button.danger(type="button" @click="removeTone(tone)") {{ t(tone.pFlags.creator ? 'Delete' : 'Remove') }}
              button.ai-editor-tone(
                v-if="savedTones < limits.saved"
                type="button"
                data-testid="ai-editor-create-tone"
                @click="createTone"
              )
                DsIcon.ai-editor-tone-icon(name="edit_stars_add")
                span.ai-editor-tone-name {{ t('Create') }}
            .ai-editor-loading(v-else-if="snapshot.tonesStatus === 'loading'" role="status") {{ t('Loading') }}
            DsButton.ai-editor-retry(v-else="" variant="ghost" size="sm" @click="model.retryTones()") {{ t('Retry') }}

        DsSection.ai-editor-preview(variant="card")
          .ai-editor-original-header
            span {{ t('AiEditor.Original') }}
            button.ai-editor-emojify(
              v-if="!snapshot.selectedTone"
              type="button"
              :aria-pressed="snapshot.emojify"
              @click="model.toggleEmojify()"
            ) {{ t('AiEditor.Emojify') }}
          RichTextHost(:controller="controller" :text="options.text")

      DsSection.ai-editor-preview(v-else="" variant="card" :data-testid="`ai-editor-${snapshot.activeTab}-tab`")
        .ai-editor-original-header {{ t('AiEditor.Original') }}
        RichTextHost(:controller="controller" :text="options.text")

      template(v-if="snapshot.composeArgs")
        .ai-editor-divider
        DsSection.ai-editor-result(variant="card" aria-live="polite")
          .ai-editor-result-header
            button.ai-editor-result-title(
              v-if="snapshot.activeTab === 'translate'"
              type="button"
              @click="chooseLanguage"
            ) {{ resultTitle() }}
            span.ai-editor-result-title(v-else="") {{ resultTitle() }}
            button.ai-editor-copy(v-if="snapshot.composeStatus === 'ready'" type="button" :aria-label="t('Copy')" @click="copyResult")
              DsIcon(name="copy" size="md")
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
            DsButton.ai-editor-retry(variant="ghost" size="sm" test-id="ai-editor-compose-retry" @click="model.retryCompose()") {{ t('Retry') }}

      DsStack.ai-editor-creator(v-if="selectedAuthorId" direction="row" align="center" justify="center" gap="xs")
        span {{ t('AiEditor.StyleBy') }}
        CreatorLink(:controller="controller" :peer-id="selectedAuthorId" @open="openCreator")

    footer.ai-editor-footer
      DsButton.ai-editor-apply-button(
        variant="primary"
        size="lg"
        test-id="ai-editor-apply"
        :disabled="!resultText"
        @click="apply"
      ) {{ t('Apply') }}
      .ai-editor-send-wrapper(v-if="options.onSend" ref="sendWrapper")
        button.btn.primary.ai-editor-send-button(
          ref="sendButton"
          type="button"
          data-testid="ai-editor-send"
          :disabled="!resultText"
          @click="sendDefault"
        )
          DsIcon(name="logo" size="xl")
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
  max-height: min(var(--ds-size-800), 100%);
  overflow: hidden;
  padding: 0;
}

.ai-editor-popup-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  min-height: var(--ds-space-16);
  padding: var(--ds-space-3) var(--ds-space-5) var(--ds-space-3-5);
  margin-bottom: 0;
}

.ai-editor-body {
  padding: 0 0 var(--ds-space-4);
  display: flex;
  flex-direction: column;
  height: 100%;
  flex: 1;
  overflow: hidden;
  --tone-height: var(--ds-size-80);
  --tone-width: var(--ds-size-88);
  --tone-border-radius: var(--ds-radius-2xl);
  --tone-icon-size: var(--ds-space-10-5);
}

.ai-editor-tabs {
  display: flex;
  gap: var(--ds-space-1);
  margin: 0 var(--section-padding-inline, var(--ds-space-4));
  padding: var(--ds-space-1);
  border-radius: var(--ds-radius-pill);
  background-color: var(--surface-color);
}

.ai-editor-tab {
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--ds-space-0-5);
  flex: 1;
  padding: var(--ds-space-2) var(--ds-space-1) var(--ds-space-1);
  border: 0;
  border-radius: var(--ds-radius-pill);
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition: background-color var(--ds-duration-md);
}

.ai-editor-tab:hover {
  background-color: var(--light-filled-secondary-text-color);
}

.ai-editor-tab.is-active {
  color: var(--primary-color);
  background-color: hsla(from var(--primary-color) h s l / 0.12);
}

.ai-editor-tab-label {
  font-size: var(--ds-text-md);
  font-weight: var(--font-weight-bold);
}

.ai-editor-scrollable {
  flex: 1;
  overflow: auto;
  padding: var(--ds-space-2) var(--ds-space-4);
}

.ai-editor-tone-card {
  border-radius: var(--ds-radius-3xl);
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

.ai-editor-tone {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  flex-shrink: 0;
  height: var(--tone-height);
  width: var(--tone-width);
  border: 0;
  border-radius: var(--tone-border-radius);
  gap: var(--ds-space-1);
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition: background-color var(--ds-duration-md);
}

.ai-editor-tone:hover {
  background-color: var(--light-filled-secondary-text-color);
}

.ai-editor-tone.is-active {
  color: var(--primary-color);
  background-color: hsla(from var(--primary-color) h s l / 0.12);
}

.ai-editor-tone-icon {
  --size: var(--tone-icon-size);
  position: relative;
  width: var(--size);
  height: var(--size);
  font-size: var(--size);
  pointer-events: none;
}

.ai-editor-tone-name {
  font-size: var(--ds-text-xs);
  font-weight: var(--font-weight-bold);
  white-space: nowrap;
  width: var(--ds-space-16);
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
}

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
.ai-editor-preview { margin-top: var(--ds-space-4); border-radius: var(--ds-radius-3xl); }
.ai-editor-result { border-radius: var(--ds-radius-3xl); }
.ai-editor-original-header,
.ai-editor-result-header { display: flex; align-items: center; justify-content: space-between; gap: var(--ds-space-2); font-weight: var(--font-weight-bold); }
.ai-editor-rich-text { max-height: var(--ds-size-240); overflow: auto; padding: var(--ds-space-3) 0; white-space: pre-wrap; word-break: break-word; }
.ai-editor-divider { margin: var(--ds-space-2) 0; border-top: var(--ds-border-width-hairline) solid var(--ds-black-10); }
.ai-editor-loading,
.ai-editor-error { padding: var(--ds-space-8) var(--ds-space-4); text-align: center; color: var(--secondary-text-color); }
.ai-editor-error { display: grid; gap: var(--ds-space-3); color: var(--danger-color); }
.ai-editor-retry,
.ai-editor-emojify,
.ai-editor-result-title,
.ai-editor-copy,
.ai-editor-creator-link { color: var(--primary-color); }
.ai-editor-creator { padding: var(--ds-space-3) var(--ds-space-4); text-align: center; color: var(--secondary-text-color); }

.ai-editor-footer {
  padding: var(--ds-space-2) var(--section-padding-inline, var(--ds-space-4)) 0;
  display: flex;
  gap: var(--ds-space-2);
}

.ai-editor-apply-button {
  flex: 1;
  border-radius: var(--ds-radius-pill);
}

.ai-editor-send-wrapper {
  position: relative;
  flex: var(--ds-space-16) 0;
  display: flex;
}

.ai-editor-send-button {
  flex: 1;
  border-radius: var(--ds-radius-pill);
  display: flex;
  align-items: center;
  justify-content: center;
}

@media (max-width: bp.$mobile-sm) {
  .vue-popup-dialog.ai-editor-popup {
    --popup-min-width: min(var(--ds-size-400), calc(100vw - var(--ds-space-4)));
    --popup-max-width: min(var(--ds-size-400), calc(100vw - var(--ds-space-4)));
  }
}
</style>
