<script setup>
import {nextTick, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import InputFieldAnimated from '@components/inputFieldAnimated';
import getRichValueWithCaret from '@helpers/dom/getRichValueWithCaret';
import {numberThousandSplitterForStars} from '@helpers/number/numberThousandSplitter';
import {createI18nAdapter} from '@/vue/adapters';
import Button from '@/vue/common/buttons/Button.vue';
import Icon from '@/vue/common/display/Icon.vue';
import TogglePill from '@/vue/common/buttons/TogglePill.vue';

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
  unsubscribe = props.controller.subscribe((value) => snapshot.value = value);
  snapshot.value = props.controller.getSnapshot();
  configureInput();
  await nextTick();
  const sendEl = sendButton.value?.el ||
    sendButton.value?.$el ||
    inputs.value?.closest?.('.simple-message-input-container')?.querySelector?.('.simple-message-input-confirm');
  if(sendEl instanceof HTMLElement) {
    props.controller.setSendButton(sendEl);
  }
});
onBeforeUnmount(() => {
  unsubscribe?.();
  inputField?.input.removeEventListener('input', updateMessageLength);
  props.controller.setInputField(undefined);
  props.controller.setSendButton(undefined);
});
</script>

<template lang="pug">
.popup-forward-footer-content
  .popup-forward-footer-item
    .popup-forward-options(v-if="snapshot.showForwardOptions || snapshot.canCopyLink || snapshot.mode === 'copy-link'")
      Button.popup-forward-copy-link(
        v-if="snapshot.canCopyLink || snapshot.mode === 'copy-link'"
        variant="secondary"
        size="xs"
        icon="link"
        test-id="forward-share-copy-link"
        @click="controller.copyLink()"
      ) {{ i18n.t('CopyShareLink') }}
      TogglePill(
        v-if="snapshot.showForwardOptions"
        variant="surface"
        icon="user"
        active-icon="check"
        :active="Boolean(snapshot.dropAuthor)"
        :label="i18n.t('Ugram.MessageTools.Forward.HideSender')"
        test-id="forward-option-hide-sender"
        @click="toggleHideSender"
      )
      TogglePill(
        v-if="snapshot.showForwardOptions && snapshot.hasCaptions"
        variant="surface"
        icon="hide"
        active-icon="check"
        :active="Boolean(snapshot.dropCaptions)"
        :label="i18n.t('Chat.Alert.Forward.Action.HideCaption', [1])"
        test-id="forward-option-hide-caption"
        @click="toggleHideCaption"
      )
    .simple-message-input-container
      .input-message-container.simple-message-input-inputs(ref="inputs")
      .popup-forward-send-actions
        span.popup-forward-send-count(
          v-if="snapshot.selectedCount > 0"
          data-testid="forward-send-count"
          :aria-label="String(snapshot.selectedCount)"
        ) {{ snapshot.selectedCount }}
        Button.btn-primary.btn-color-primary.simple-message-input-confirm(
          ref="sendButton"
          variant="primary"
          :class="{'has-stars': !!snapshot.totalStars}"
          :aria-label="i18n.t('Send')"
          :disabled="snapshot.mode !== 'send'"
          @click="controller.send()"
        )
          .simple-message-input-confirm-content
            .simple-message-input-confirm-content-item
              span.simple-message-input-confirm-inner(v-if="snapshot.totalStars")
                Icon.star.simple-message-input-confirm-inner-star(name="star")
                | {{ numberThousandSplitterForStars(String(snapshot.totalStars)) }}
              Icon.logo.simple-message-input-confirm-icon(
                v-if="!snapshot.totalStars"
                name="send"
              )
</template>
