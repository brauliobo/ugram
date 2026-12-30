<script setup>
import {computed} from 'vue';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import {createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import rootScope from '@lib/rootScope';
import Icon from '@/vue/common/display/Icon.vue';

const props = defineProps({
  peerId: {type: Number, required: true},
  peersAdapter: {type: Object, required: false}
});
const i18n = createI18nAdapter();
const {peer} = usePeers({adapter: props.peersAdapter});
const peerAccessor = peer(() => props.peerId);
const communityId = computed(() => getLinkedCommunityId(peerAccessor.value));
const label = computed(() => i18n.t('Community.Chats'));

function openCommunity(event) {
  event.preventDefault();
  event.stopPropagation();
  if(!communityId.value) return;
  rootScope.dispatchEvent('open_community_forum', {
    childPeerId: props.peerId,
    communityId: communityId.value
  });
}
</script>

<template lang="pug">
button.community-child-badge.dialog-avatar-corner-badge(
  v-if="communityId"
  type="button"
  data-dialog-list-action="true"
  :aria-label="label"
  @mousedown.stop
  @keydown.stop
  @click="openCommunity"
)
  span.community-child-badge__hit-area(aria-hidden="true")
  Icon(name="down")
</template>

<style scoped>
.community-child-badge {
  position: absolute;
  z-index: 3;
  top: var(--ds-space-11);
  inset-inline-start: var(--ds-space-11-5);
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-4-5);
  height: var(--ds-space-4-5);
  padding: 0;
  border: var(--ds-border-width-medium) solid var(--background, var(--surface-color));
  border-radius: var(--ds-radius-round);
  appearance: none;
  background: var(--surface-color);
  box-shadow: 0 var(--ds-space-px) var(--ds-space-0-5) var(--ds-black-18);
  color: var(--primary-text-color);
  cursor: pointer;
  font-size: var(--ds-text-2xs);
  line-height: var(--ds-leading-none);
  pointer-events: auto;
  transition: transform var(--chatlist-badge-transition-in);
}

.community-child-badge:focus-visible {
  outline: var(--ds-border-width-medium) solid var(--primary-color);
  outline-offset: var(--ds-space-0-5);
}

.community-child-badge__hit-area {
  position: absolute;
  top: calc(var(--ds-space-9) * -1);
  inset-inline-start: calc(var(--ds-space-9-5) * -1);
  width: var(--ds-space-13-5);
  height: var(--ds-space-13-5);
}
</style>
