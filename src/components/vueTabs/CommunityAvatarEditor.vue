<script setup vapor>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import avatarStyles from '@components/communities/communityAvatar.module.scss';
import CommunityAvatar from '@components/vueTabs/CommunityAvatar.vue';
import CommunityAvatarDecoration from '@components/vueTabs/CommunityAvatarDecoration.vue';

const props = defineProps({
  editor: {type: Object, required: true},
  hasPreview: {type: Boolean, required: true},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  size: {type: Number, default: 120},
  title: {type: String, required: true},
  uploadLabel: {type: String, required: true}
});
const host = ref();

function activate(event) {
  if(event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    props.editor.container.click();
  }
}

onMounted(() => {
  const container = props.editor.container;
  container.classList.add(avatarStyles.EditorControl);
  container.setAttribute('role', 'button');
  container.setAttribute('tabindex', '0');
  container.setAttribute('aria-label', props.uploadLabel);
  container.addEventListener('keydown', activate);
  host.value.append(container);
});
onBeforeUnmount(() => {
  const container = props.editor.container;
  container.removeEventListener('keydown', activate);
  container.classList.remove(avatarStyles.EditorControl);
  container.remove();
});
</script>

<template lang="pug">
div(:class="avatarStyles.EditorFrame" :style="{'--community-avatar-size': `${size}px`}")
  CommunityAvatarDecoration
  CommunityAvatar(
    v-if="!hasPreview"
    :class="avatarStyles.EditorPlaceholder"
    :decorated="false"
    :peer-id="peerId"
    :size="size"
    :title="title"
    :middleware="middleware"
  )
  .community-avatar-editor-host(ref="host")
</template>

<style scoped>
.community-avatar-editor-host {
  position: absolute;
  z-index: 2;
  inset: 0;
}
</style>
