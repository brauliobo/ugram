<script setup>
import {computed} from 'vue';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import formatNumber from '@helpers/number/formatNumber';
import {createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import DsButton from '@/vue/common/DsButton.vue';
import DsIcon from '@/vue/common/DsIcon.vue';
import DsRow from '@/vue/common/DsRow.vue';
import DsStack from '@/vue/common/DsStack.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {getCommunityPeerParticipantsCount} from '@components/communities/communityPeerStatus';
import {getCommunityPendingRequestSuggestionKey} from '@components/communities/communityPendingRequestPresentation';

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

function apply(reject, event) {
  event?.stopPropagation?.();
  if(!props.disabled) emit('apply', props.request, reject);
}
</script>

<template lang="pug">
.community-request-row(
  :class="{'is-disabled': disabled}"
  role="button"
  :tabindex="disabled ? -1 : 0"
  data-testid="community-pending-request-row"
  :data-peer-id="peerId"
  @click="activate"
  @keydown.enter.prevent="activate"
  @keydown.space.prevent="activate"
)
  DsRow(:disabled="disabled")
    template(#leading="")
      .community-request-avatar
        SessionAvatar.community-request-peer-avatar(:peer-id="peerId" :size="42" :middleware="middleware")
        span.community-request-avatar-overlay(v-if="requester")
          SessionAvatar(:peer-id="requestedByPeerId" :size="18" :middleware="middleware")
    DsStack(gap="xs" full-width)
      .community-request-title
        SessionPeerTitle(:peer-id="peerId")
        DsStack.community-request-metadata(direction="row" gap="xs" align="center")
          span.community-request-pill(
            v-if="membersCount !== undefined"
            :aria-label="i18n.t('Members', [membersCount])"
          )
            DsIcon.tgico-group_filled.community-request-pill-icon(name="group_filled" size="sm")
            span {{ formatNumber(membersCount, 1) }}
          span.community-request-pill(
            v-if="!request.pFlags.visible"
            :aria-label="i18n.t('Community.Hidden')"
          )
            DsIcon.tgico-eye2.community-request-pill-icon(name="eye2" size="sm")
      .community-request-subtitle
        template(v-if="requester")
          SessionPeerTitle(:peer-id="requestedByPeerId")
          | {{ ` ${i18n.t(suggestionKey)}` }}
        template(v-else) {{ i18n.t('Community.SuggestedBySomeone') }}
      DsStack.community-request-actions(direction="row" gap="sm" align="center")
        DsButton(
          variant="primary"
          size="sm"
          :disabled="disabled"
          test-id="community-pending-add"
          @click="apply(false, $event)"
        ) {{ i18n.t('Add') }}
        DsButton(
          variant="ghost"
          size="sm"
          :disabled="disabled"
          test-id="community-pending-decline"
          @click="apply(true, $event)"
        ) {{ i18n.t('Decline') }}
</template>

<style scoped>
.community-request-row {
  border-radius: var(--ds-radius-md);
  cursor: pointer;
  transition: background-color var(--ds-duration-fast) var(--ds-ease-standard);
}

.community-request-row:hover:not(.is-disabled),
.community-request-row:focus-visible:not(.is-disabled) {
  background: var(--ds-hover-surface, var(--light-secondary-text-color));
  outline: none;
}

.community-request-row.is-disabled {
  cursor: default;
}

.community-request-avatar {
  position: relative;
  display: inline-flex;
  align-self: flex-start;
  overflow: visible;
}

.community-request-peer-avatar {
  flex: none;
}

.community-request-avatar-overlay {
  position: absolute;
  right: calc(var(--ds-space-0-75) * -1);
  bottom: calc(var(--ds-space-0-75) * -1);
  display: flex;
  border: var(--ds-border-surface);
  border-radius: var(--ds-radius-round);
}

.community-request-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ds-space-1-5);
  color: var(--primary-text-color);
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
}

.community-request-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-snug);
}

.community-request-metadata {
  display: inline-flex;
}

.community-request-pill {
  display: inline-flex;
  min-width: var(--ds-space-6);
  height: var(--ds-space-6);
  align-items: center;
  justify-content: center;
  gap: var(--ds-space-0-5);
  padding: 0 var(--ds-space-1-5);
  border-radius: var(--ds-radius-lg);
  background: var(--light-secondary-text-color);
  color: var(--secondary-text-color);
  font-size: var(--type-caption-size);
  line-height: var(--ds-leading-none);
}

.community-request-pill-icon {
  font-size: var(--ds-text-md);
}

.community-request-actions {
  margin-top: var(--ds-space-1);
}
</style>
