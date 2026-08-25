<script setup vapor>
import {computed} from 'vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import formatNumber from '@helpers/number/formatNumber';
import {createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {getCommunityPeerParticipantsCount} from '@components/communities/communityPeerStatus';
import {getCommunityPendingRequestSuggestionKey} from '@components/communities/communityPendingRequestPresentation';
import styles from '@components/communities/communityManagement.module.scss';
import sharedStyles from '@components/communities/communityShared.module.scss';

const props = defineProps({
  request: {type: Object, required: true},
  disabled: {type: Boolean, required: false},
  middleware: {type: [Function, Object], required: true},
  peersAdapter: {type: Object, required: false}
});
const emit = defineEmits(['activate', 'apply']);
const i18n = createI18nAdapter();
const peerId = computed(() => getPeerId(props.request.peer));
const requestedByPeerId = computed(() => props.request.requested_by.toPeerId(false));
const {peer} = usePeers({adapter: props.peersAdapter});
const candidate = peer(peerId);
const requester = peer(requestedByPeerId);
const membersCount = computed(() => getCommunityPeerParticipantsCount(candidate.value));
const suggestionKey = computed(() => getCommunityPendingRequestSuggestionKey(candidate.value));

function activate() {
  if(!props.disabled) emit('activate', props.request);
}

function apply(reject) {
  if(!props.disabled) emit('apply', props.request, reject);
}
</script>

<template lang="pug">
.row.row-clickable.hover-effect.row-with-padding(
  :class="{disabled}"
  role="button"
  :tabindex="disabled ? -1 : 0"
  data-testid="community-pending-request-row"
  :data-peer-id="peerId"
  @click="activate"
  @keydown.enter.prevent="activate"
  @keydown.space.prevent="activate"
)
  .row-media.row-media-abitbigger(:class="[sharedStyles.avatarMedia, styles.requestAvatarMedia]")
    SessionAvatar(:class="sharedStyles.peerAvatar" :peer-id="peerId" :size="42" :middleware="middleware")
    span(v-if="requester" :class="sharedStyles.peerAvatarOverlay")
      SessionAvatar(:peer-id="requestedByPeerId" :size="18" :middleware="middleware")
  .row-title-row.row-row
    .row-title
      SessionPeerTitle(:peer-id="peerId")
      span(:class="styles.requestMetadata")
        span(
          v-if="membersCount !== undefined"
          :class="styles.requestMetadataPill"
          :aria-label="i18n.t('Members', [membersCount])"
        )
          span.tgico.tgico-group_filled(:class="styles.requestMetadataIcon" aria-hidden="true")
          span {{ formatNumber(membersCount, 1) }}
        span(
          v-if="!request.pFlags.visible"
          :class="styles.requestMetadataPill"
          :aria-label="i18n.t('Community.Hidden')"
        )
          span.tgico.tgico-eye2(:class="styles.requestMetadataIcon" aria-hidden="true")
    .row-subtitle
      template(v-if="requester")
        SessionPeerTitle(:peer-id="requestedByPeerId")
        | {{ ` ${i18n.t(suggestionKey)}` }}
      template(v-else) {{ i18n.t('Community.SuggestedBySomeone') }}
    div(:class="styles.requestActions")
      button.btn-primary.btn-control-small(
        :class="styles.requestAction"
        type="button"
        :disabled="disabled"
        data-testid="community-pending-add"
        @click.stop="apply(false)"
      ) {{ i18n.t('Add') }}
      button.btn-transparent.btn-control-small.primary(
        :class="styles.requestAction"
        type="button"
        :disabled="disabled"
        data-testid="community-pending-decline"
        @click.stop="apply(true)"
      ) {{ i18n.t('Decline') }}
</template>
