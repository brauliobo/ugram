<script setup>
import {computed} from 'vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import avatarStyles from '@components/communities/communityAvatar.module.scss';

const props = defineProps({
  community: {type: Object, required: false},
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
  svg(:class="avatarStyles.Decoration" width="125" height="100" viewBox="0 0 125 100" fill="none" aria-hidden="true")
    path(opacity=".15" d="M26 12c-5 9-4 21-4 33v10c0 16 0 25 8 38-8-5-10-13-12-25l-4-22c-3-17-2-25 12-34Z" fill="currentColor")
    path(opacity=".1" d="M10 26c-1 8 2 22 6 42 2 12 4 19 9 24-7-4-9-10-12-19L6 54c-5-14-5-21 4-28Z" fill="currentColor")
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
  color: #fff;
  font-size: calc(var(--community-avatar-size) * .4);
}
</style>
