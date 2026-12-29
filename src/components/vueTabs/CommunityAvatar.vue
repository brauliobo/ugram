<script setup vapor>
import {computed} from 'vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import CommunityAvatarDecoration from '@components/vueTabs/CommunityAvatarDecoration.vue';
import avatarStyles from '@components/communities/communityAvatar.module.scss';

const props = defineProps({
  community: {type: Object, required: false},
  decorated: {type: Boolean, default: true},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: false},
  size: {type: Number, default: 120},
  title: {type: String, required: true}
});

const resolvedPeerId = computed(() => props.community?.id?.toPeerId(true) || props.peerId);
const initial = computed(() => [...props.title.trim()][0]?.toLocaleUpperCase() || '?');
</script>

<template lang="pug">
div(
  :class="avatarStyles.Container"
  :style="{'--community-avatar-size': `${size}px`}"
  data-testid="community-avatar"
)
  CommunityAvatarDecoration(v-if="decorated")
  .community-avatar-content(:class="avatarStyles.Avatar")
    SessionAvatar(v-if="resolvedPeerId" :peer-id="resolvedPeerId" :size="size" :middleware="middleware")
    span.community-avatar-initial(v-else aria-hidden="true") {{ initial }}
</template>

<style scoped>
.community-avatar-content,
.community-avatar-initial {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: var(--community-avatar-radius);
}

.community-avatar-initial {
  background: var(--primary-color);
  color: var(--ds-color-white);
  font-size: calc(var(--community-avatar-size) * .4);
}
</style>
