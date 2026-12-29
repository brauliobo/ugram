<script setup>
import {onMounted, ref} from 'vue';
import Icons from '@/icons';
import DsButton from '@/vue/common/DsButton.vue';
import DsStack from '@/vue/common/DsStack.vue';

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
DsStack.community-header(data-testid="media-header" align="center" gap="xs")
  .community-avatar
    .community-avatar-slot(ref="avatarSlotRef")
  .community-title.text-center.text-overflow-wrap {{ title }}
  .community-subtitle.text-center.text-overflow-wrap(v-if="subtitle") {{ subtitle }}
DsStack.community-info.popup-community-private-chat-info(direction="row" align="center" justify="center" gap="xs")
  span.ds-icon.tgico.inline-icon.inline-icon-left(data-icon="eye2" aria-hidden="true") {{ eyeIcon }}
  span {{ infoText }}
Teleport(:to="footerTarget")
  DsButton.popup-footer-button.text-bold(
    v-if="canOpenChat"
    variant="ghost"
    size="lg"
    full-width
    @click="onOpenChat"
  ) {{ openLabel }}
  DsButton.popup-footer-button(
    variant="primary"
    size="lg"
    full-width
    :disabled="ownerDisabled"
    @click="onMessageOwner"
  ) {{ ownerLabel }}
</template>

<style scoped>
.community-header {
  padding-top: var(--ds-space-6);
  margin-bottom: var(--ds-space-4);
}

.community-avatar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-size-100);
  height: var(--ds-size-100);
  margin: var(--ds-space-0-5) auto var(--ds-space-2);
}

.community-avatar-slot {
  display: contents;
}

.community-title,
.community-subtitle {
  padding-inline: var(--ds-space-4);
}

.community-title {
  font-size: var(--type-display-size);
  line-height: var(--type-display-leading);
  font-weight: var(--font-weight-bold);
  margin-bottom: var(--ds-space-1);
}

.community-subtitle {
  margin-top: var(--ds-space-0-5);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  line-height: var(--type-caption-leading);
}

.community-info {
  padding: 0 var(--ds-space-4);
  text-align: center;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
