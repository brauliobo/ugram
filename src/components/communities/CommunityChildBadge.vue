<script setup vapor>
import {computed} from 'vue';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import {getIconContent} from '@components/icon';
import {createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import styles from '@components/communities/communityDialog.module.scss';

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
  void import('@lib/appDialogsManager').then(({default: manager}) => {
    if(manager.forumTab?.peerId === props.peerId) {
      manager.toggleForumTab();
      return;
    }
    manager.toggleForumTabByPeerId(communityId.value.toPeerId(true), true, false);
  });
}
</script>

<template lang="pug">
button(
  v-if="communityId"
  type="button"
  :class="[styles.ChildBadge, 'dialog-avatar-corner-badge']"
  data-dialog-list-action="true"
  :aria-label="label"
  @mousedown.stop
  @keydown.stop
  @click="openCommunity"
)
  span(:class="styles.ChildBadgeHitArea" aria-hidden="true")
  span.tgico(aria-hidden="true") {{ getIconContent('down') }}
</template>
