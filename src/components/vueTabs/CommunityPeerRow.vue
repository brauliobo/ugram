<script setup vapor>
import {computed} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import usePeers from '@/vue/composables/usePeers';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import {getCommunityPeerParticipantsCount} from '@components/communities/communityPeerStatus';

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
const title = computed(() => {
  const current = value.value;
  if(!current) return String(props.peerId);
  if(current._ === 'user') return [current.first_name, current.last_name].filter(Boolean).join(' ') || current.username || String(props.peerId);
  return current.title || String(props.peerId);
});
const status = computed(() => {
  if(props.subtitle) return props.subtitle;
  const current = value.value;
  if(current?._ === 'user' && current.pFlags?.bot) return i18n.t('Bot');
  const count = getCommunityPeerParticipantsCount(current);
  if(count !== undefined) return i18n.t(current?._ === 'channel' && !current.pFlags?.megagroup ? 'Subscribers' : 'Members', [count]);
  return i18n.t(current?._ === 'channel' && !current.pFlags?.megagroup ? 'Channel' : 'Group');
});
</script>

<template lang="pug">
.community-peer-row.row.hover-effect.row-with-padding(
  :class="{disabled, 'row-clickable': interactive}"
  :role="interactive && !disabled ? 'button' : undefined"
  :tabindex="interactive && !disabled ? 0 : undefined"
  :data-peer-id="peerId"
  @click="interactive && !disabled && emit('activate')"
  @keydown.enter.prevent="interactive && !disabled && emit('activate')"
  @keydown.space.prevent="interactive && !disabled && emit('activate')"
)
  .row-media.row-media-abitbigger
    SessionAvatar(:peer-id="peerId" :size="42" :middleware="middleware")
  .row-row
    .row-title {{ title }}
    .row-subtitle {{ status }}
  button.btn-icon.tgico.tgico-crossround.community-peer-remove(
    v-if="removable"
    type="button"
    :disabled="disabled"
    :aria-label="i18n.t('Community.RemoveChat')"
    @click.stop="emit('remove')"
  )
</template>

<style scoped>
.community-peer-row {
  position: relative;
}

.community-peer-row.disabled {
  pointer-events: none;
  opacity: .6;
}

.community-peer-remove {
  margin-inline-start: auto;
}
</style>
