<script setup>
import {computed} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getCommunityPeerParticipantsCount} from '@components/communities/communityPeerStatus';
import {getPeerDisplayName} from '@helpers/peerDisplayName';

const props = defineProps({
  disabled: {type: Boolean, required: false},
  interactive: {type: Boolean, default: true},
  middleware: {type: [Function, Object], required: true},
  peerId: {type: Number, required: true},
  peersAdapter: {type: Object, required: false},
  removable: {type: Boolean, required: false},
  subtitle: {type: String, required: false}
});
const emit = defineEmits(['activate', 'remove']);
const i18n = createI18nAdapter();
const {peer} = usePeers({adapter: props.peersAdapter});
const value = peer(() => props.peerId);
const title = computed(() => getPeerDisplayName(value.value, {fallback: String(props.peerId)}));
const status = computed(() => {
  if(props.subtitle) return props.subtitle;
  const current = value.value;
  if(current?._ === 'user' && current.pFlags?.bot) return i18n.t('Bot');
  const count = getCommunityPeerParticipantsCount(current);
  if(count !== undefined) return i18n.t(current?._ === 'channel' && !current.pFlags?.megagroup ? 'Subscribers' : 'Members', [count]);
  return i18n.t(current?._ === 'channel' && !current.pFlags?.megagroup ? 'Channel' : 'Group');
});

function activate() {
  if(props.interactive && !props.disabled) emit('activate');
}
</script>

<template lang="pug">
Row.community-peer-row(
  single-line
  :clickable="interactive && !removable"
  :disabled="Boolean(disabled)"
  :title="title"
  :subtitle="status"
  :class="{disabled, 'is-clickable': interactive && removable && !disabled}"
  :role="interactive && removable && !disabled ? 'button' : undefined"
  :tabindex="interactive && removable && !disabled ? 0 : undefined"
  :data-peer-id="peerId"
  @click="activate"
  @keydown.enter.prevent="activate"
  @keydown.space.prevent="activate"
)
  template(#leading="")
    SessionAvatar(:peer-id="peerId" :size="42" :middleware="middleware")
  template(v-if="removable" #trailing="")
    button.btn-icon.community-peer-remove(
      type="button"
      :disabled="disabled"
      :aria-label="i18n.t('Community.RemoveChat')"
      @click.stop="emit('remove')"
    )
      Icon(name="crossround" size="lg" muted)
</template>

<style scoped>
.community-peer-row {
  min-height: var(--ds-space-15);
}

.community-peer-row.disabled {
  pointer-events: none;
}
</style>
