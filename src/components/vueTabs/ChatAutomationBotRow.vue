<script setup vapor>
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import SessionPeerTitle from '@components/vueTabs/SessionPeerTitle.vue';
import {createI18nAdapter} from '@/vue/adapters';

const props = defineProps({
  addable: {type: Boolean, required: false},
  middleware: {type: [Function, Object], required: true},
  userId: {type: Number, required: true}
});
const emit = defineEmits(['activate', 'add']);
const i18n = createI18nAdapter();

function activate() {
  emit('activate', props.userId);
}
</script>

<template lang="pug">
.chat-automation-bot-row.row.row-clickable.hover-effect.row-with-padding(
  role="button"
  tabindex="0"
  :data-user-id="userId"
  data-testid="chat-automation-bot-row"
  @click="activate"
  @keydown.enter.prevent="activate"
  @keydown.space.prevent="activate"
)
  .row-media.row-media-abitbigger
    SessionAvatar(:peer-id="userId.toPeerId(false)" :size="42" :middleware="middleware")
  .row-row
    .row-title
      SessionPeerTitle(:peer-id="userId.toPeerId(false)")
    .row-subtitle
      SessionPeerTitle(:peer-id="userId.toPeerId(false)" username)
  button.btn-primary.btn-color-primary.btn-control-small.chat-automation-bot-add(
    v-if="addable"
    type="button"
    data-testid="chat-automation-add-bot"
    @click.stop="emit('add', userId)"
  ) {{ i18n.t('Add') }}
</template>

<style scoped>
.chat-automation-bot-row {
  align-items: center;
  display: flex;
  min-width: 0;
}

.chat-automation-bot-add {
  flex: 0 0 auto;
  margin-inline-start: var(--ds-space-2);
}
</style>
