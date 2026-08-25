<script setup vapor>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import I18n from '@lib/langPack';

const props = defineProps({
  isPreview: {type: Boolean, required: true},
  model: {type: Object, required: true}
});

const backIcon = getIconContent(props.isPreview ? 'close' : 'left');
const root = ref();
const btnBack = ref();
const chatInfo = ref();
const chatInfoContainer = ref();
const chatUtils = ref();
const content = ref();
const floatingPlatesWrapper = ref();
const person = ref();
const subtitle = ref();
const title = ref();
const languageVersion = ref(0);
let unsubscribeLanguage;

const backLabel = computed(() => {
  languageVersion.value;
  return I18n.format(props.isPreview ? 'Close' : 'StarsRating.Back', true);
});
const profileLabel = computed(() => {
  languageVersion.value;
  return I18n.format('Info', true);
});

function getElements() {
  return {
    container: root.value,
    btnBack: btnBack.value,
    chatInfo: chatInfo.value,
    chatInfoContainer: chatInfoContainer.value,
    chatUtils: chatUtils.value,
    content: content.value,
    floatingPlatesWrapper: floatingPlatesWrapper.value,
    person: person.value,
    subtitle: subtitle.value,
    title: title.value
  };
}

onMounted(() => {
  unsubscribeLanguage = I18n.subscribe(() => languageVersion.value++);
});
onBeforeUnmount(() => unsubscribeLanguage?.());

defineExpose({getElements});
</script>

<template lang="pug">
.sidebar-header.topbar.hide(ref="root" data-floating="0" data-testid="chat-topbar" style="width: var(--chat-width); max-width: 100%;")
  .chat-info-container(ref="chatInfoContainer")
    button.btn-icon.sidebar-close-button(
      ref="btnBack"
      type="button"
      data-testid="chat-topbar-back"
      :aria-label="backLabel"
      @click.stop="model.activateBack"
    )
      span.tgico.button-icon(aria-hidden="true") {{ backIcon }}
    button.chat-info.chat-info-button(
      ref="chatInfo"
      type="button"
      data-testid="chat-topbar-profile"
      :aria-label="profileLabel"
      @click="model.activateProfile"
    )
      .person(ref="person")
        .content(ref="content")
          .top
            .user-title(ref="title")
          .bottom
            .info(ref="subtitle")
    .chat-utils(ref="chatUtils" data-testid="chat-topbar-actions")
  .topbar-floating-plates.hide(ref="floatingPlatesWrapper" data-testid="chat-topbar-plates")
</template>
