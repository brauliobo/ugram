<script setup vapor>
import {onMounted, ref} from 'vue';
import Icons from '@/icons';
import mediaHeaderStyles from '@components/mediaHeader.module.scss';
import styles from '@components/popups/communityPrivateChat.module.scss';

const props = defineProps({
  title: {type: String, required: true},
  subtitle: {type: String, default: undefined},
  infoText: {type: String, required: true},
  openLabel: {type: String, default: undefined},
  ownerLabel: {type: String, required: true},
  canOpenChat: {type: Boolean, default: false},
  ownerDisabled: {type: Boolean, default: false},
  avatarElement: {type: Object, required: true},
  footerTarget: {type: Object, required: true},
  onOpenChat: {type: Function, required: true},
  onMessageOwner: {type: Function, required: true}
});

const avatarSlotRef = ref(null);
const eyeIcon = Icons.eye2 ? String.fromCharCode(parseInt(Icons.eye2, 16)) : '';

onMounted(() => {
  if(avatarSlotRef.value && props.avatarElement) {
    avatarSlotRef.value.replaceChildren(props.avatarElement);
  }
});
</script>

<template lang="pug">
div(
  data-testid="media-header"
  :class="[mediaHeaderStyles.marginBottom, styles.mediaHeader]"
)
  div(
    :class="mediaHeaderStyles.sticker"
    :style="{'--sticker-size': '100px'}"
  )
    div(ref="avatarSlotRef" :style="{display: 'contents'}")
  div(:class="[mediaHeaderStyles.title, 'text-center', 'text-overflow-wrap']") {{ title }}
  div(
    v-if="subtitle"
    :class="[mediaHeaderStyles.subtitle, mediaHeaderStyles.secondary, 'text-center', 'text-overflow-wrap']"
  ) {{ subtitle }}
div(:class="[styles.info, 'popup-community-private-chat-info']")
  span.tgico.inline-icon.inline-icon-left(data-icon="eye2" aria-hidden="true") {{ eyeIcon }}
  | {{ infoText }}
Teleport(:to="footerTarget")
  button.popup-footer-button.btn-primary.btn-transparent.primary.text-bold(
    v-if="canOpenChat"
    type="button"
    @click="onOpenChat"
  ) {{ openLabel }}
  button.popup-footer-button.btn-primary(
    type="button"
    :disabled="ownerDisabled"
    @click="onMessageOwner"
  ) {{ ownerLabel }}
</template>
