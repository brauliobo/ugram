<script setup vapor>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import InputFieldAnimated from '@components/inputFieldAnimated';
import {getIconContent} from '@components/icon';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  controller: {type: Object, required: true}
});
const i18n = createI18nAdapter();
const inputs = ref();
const sendButton = ref();
const snapshot = shallowRef(props.controller.getSnapshot());
let inputField;
let unsubscribe;

function configureInput() {
  inputField = new InputFieldAnimated({
    name: 'message',
    placeholder: 'PreviewSender.CaptionPlaceholder',
    withLinebreaks: true
  });
  for(const input of [inputField.input, inputField.inputFake]) {
    input.classList.replace('input-field-input', 'input-message-input');
    input.classList.add('simple-message-input-input');
  }
  inputField.input.setAttribute('aria-label', i18n.t('PreviewSender.CaptionPlaceholder'));
  inputField.placeholder.classList.add('input-message-placeholder', 'simple-message-input-placeholder');
  inputs.value.append(inputField.input, inputField.placeholder, inputField.inputFake);
  inputField.input.addEventListener('input', updateMessageLength);
  props.controller.setInputField(inputField);
}

function updateMessageLength() {
  const {value} = getRichValueWithCaret(inputField.input);
  const trimmed = value.trim();
  props.controller.setMessageLength(trimmed ? value.length : 0);
}

function toggleHideSender() {
  props.controller.setDropAuthor?.(!snapshot.value.dropAuthor);
}

function toggleHideCaption() {
  props.controller.setDropCaptions?.(!snapshot.value.dropCaptions);
}

onMounted(async() => {
  configureInput();
  await nextTick();
  props.controller.setSendButton(sendButton.value);
  unsubscribe = props.controller.subscribe((value) => snapshot.value = value);
});
onBeforeUnmount(() => {
  unsubscribe?.();
  inputField?.input.removeEventListener('input', updateMessageLength);
  props.controller.setInputField(undefined);
  props.controller.setSendButton(undefined);
});
</script>

<template lang="pug">
.popup-forward-footer-content(:class="{'is-hidden': snapshot.mode === 'hidden'}")
  .popup-forward-footer-item(v-show="snapshot.mode === 'copy-link'")
    button.popup-footer-button.btn-primary.btn-color-primary(
      type="button"
      @click="controller.copyLink()"
    ) {{ i18n.t('CopyShareLink') }}
  .popup-forward-footer-item(v-show="snapshot.mode !== 'copy-link'")
    .popup-forward-options(v-if="snapshot.showForwardOptions")
      button.popup-forward-option-pill(
        type="button"
        data-testid="forward-option-hide-sender"
        :class="{'is-active': snapshot.dropAuthor}"
        :aria-pressed="snapshot.dropAuthor ? 'true' : 'false'"
        @click="toggleHideSender"
      )
        span.tgico.popup-forward-option-check(aria-hidden="true") {{ getIconContent(snapshot.dropAuthor ? 'check' : 'user') }}
        span {{ i18n.t('Ugram.MessageTools.Forward.HideSender') }}
      button.popup-forward-option-pill(
        v-if="snapshot.hasCaptions"
        type="button"
        data-testid="forward-option-hide-caption"
        :class="{'is-active': snapshot.dropCaptions}"
        :aria-pressed="snapshot.dropCaptions ? 'true' : 'false'"
        @click="toggleHideCaption"
      )
        span.tgico.popup-forward-option-check(aria-hidden="true") {{ getIconContent(snapshot.dropCaptions ? 'check' : 'hide') }}
        span {{ i18n.t('Chat.Alert.Forward.Action.HideCaption', [1]) }}
    .simple-message-input-container
      .input-message-container.simple-message-input-inputs(ref="inputs")
      button.btn-primary.btn-color-primary.simple-message-input-confirm(
        ref="sendButton"
        type="button"
        :class="{'has-stars': !!snapshot.totalStars}"
        :aria-label="i18n.t('Send')"
        :disabled="snapshot.mode !== 'send'"
        @click="controller.send()"
      )
        .simple-message-input-confirm-content
          .simple-message-input-confirm-content-item
            span.simple-message-input-confirm-inner(v-if="snapshot.totalStars")
              span.tgico.star.simple-message-input-confirm-inner-star(aria-hidden="true")
              | {{ numberThousandSplitterForStars(String(snapshot.totalStars)) }}
            span.tgico.logo.simple-message-input-confirm-icon(
              v-if="!snapshot.totalStars"
              aria-hidden="true"
            ) {{ getIconContent('send') }}
</template>
