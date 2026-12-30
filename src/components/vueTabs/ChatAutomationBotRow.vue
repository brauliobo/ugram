<script setup>
import Button from '@/vue/common/buttons/Button.vue';
import Row from '@/vue/common/layout/Row.vue';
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
Row.chat-automation-bot-row(
  single-line
  role="button"
  tabindex="0"
  :data-user-id="userId"
  test-id="chat-automation-bot-row"
  @click="activate"
  @keydown.enter.prevent="activate"
  @keydown.space.prevent="activate"
)
  template(#leading="")
    SessionAvatar(:peer-id="userId.toPeerId(false)" :size="42" :middleware="middleware")
  .chat-automation-bot-title
    SessionPeerTitle(:peer-id="userId.toPeerId(false)")
  .chat-automation-bot-subtitle
    SessionPeerTitle(:peer-id="userId.toPeerId(false)" username)
  template(v-if="addable" #trailing="")
    Button(
      variant="primary"
      size="sm"
      test-id="chat-automation-add-bot"
      @click.stop="emit('add', userId)"
    ) {{ i18n.t('Add') }}
</template>

<style scoped>
.chat-automation-bot-row {
  cursor: pointer;
  min-height: var(--ds-space-15);
}

.chat-automation-bot-row:hover,
.chat-automation-bot-row:focus-visible {
  background: var(--ds-hover-surface);
  outline: none;
}

.chat-automation-bot-title {
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-medium);
  line-height: var(--ds-leading-snug);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-automation-bot-subtitle {
  color: var(--secondary-text-color);
  font-size: var(--type-secondary-size);
  line-height: var(--type-secondary-leading);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
