<script setup vapor>
import {ref, shallowRef} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import {
  createEditBotUsernamesController,
  getEditBotUsernames
} from '@components/vueTabs/editBotModel';

const props = defineProps({
  actions: {type: Object, required: true},
  managers: {type: Object, required: true},
  peerId: {type: Number, required: true},
  user: {type: Object, required: true}
});
const emit = defineEmits(['focus-main']);
const i18n = createI18nAdapter();
const usernames = shallowRef(getEditBotUsernames(props.user));
const busyUsername = ref('');
const controller = createEditBotUsernamesController({
  managers: props.managers,
  peerId: props.peerId,
  confirm: props.actions.confirm,
  onError: (error) => {
    console.error('edit bot username action error', error);
    props.actions.notify('Error.AnError');
  }
});

function status(username) {
  if(username.editable) return i18n.t('UsernameLinkBotUsername');
  return i18n.t(username.active ? 'UsernameLinkActive' : 'UsernameLinkInactive');
}

async function activate(username) {
  if(username.editable) {
    emit('focus-main');
    return;
  }
  busyUsername.value = username.username;
  if(await controller.toggle(username)) username.active = !username.active;
  busyUsername.value = '';
}

async function move(index, offset) {
  const target = index + offset;
  if(target < 0 || target >= usernames.value.length) return;
  const previous = [...usernames.value];
  const next = [...usernames.value];
  next.splice(target, 0, next.splice(index, 1)[0]);
  usernames.value = next;
  if(!(await controller.reorder(next))) usernames.value = previous;
}

defineExpose({dispose: () => controller.dispose()});
</script>

<template lang="pug">
section.sidebar-left-section-container(v-if="usernames.length" data-testid="edit-bot-usernames")
  .sidebar-left-section
    .sidebar-left-section-name {{ i18n.t('UsernamesProfileHeader') }}
    .sidebar-left-section-content.edit-bot-usernames
      .row.row-clickable.hover-effect.row-with-padding(
        v-for="(username, index) in usernames"
        :key="username.username"
        role="button"
        tabindex="0"
        :class="{disabled: busyUsername === username.username}"
        :data-testid="`edit-bot-secondary-${username.username}`"
        @click="activate(username)"
        @keydown.enter.prevent="activate(username)"
        @keydown.space.prevent="activate(username)"
      )
        .row-media.row-media-abitbigger.avatar-gradient
          span.tgico.tgico-link
        .row-row
          .row-title @{{ username.username }}
          .row-subtitle {{ status(username) }}
        .edit-bot-username-order(v-if="username.active && !username.editable")
          button.btn-icon(
            type="button"
            :disabled="index === 0"
            :aria-label="`@${username.username} ↑`"
            :data-testid="`edit-bot-username-up-${username.username}`"
            @click.stop="move(index, -1)"
          )
            span(aria-hidden="true") ↑
          button.btn-icon(
            type="button"
            :disabled="index === usernames.length - 1"
            :aria-label="`@${username.username} ↓`"
            :data-testid="`edit-bot-username-down-${username.username}`"
            @click.stop="move(index, 1)"
          )
            span(aria-hidden="true") ↓
    .sidebar-left-section-caption.sidebar-left-section-content {{ i18n.t('UsernamesBotHelp') }}
</template>

<style scoped>
.edit-bot-usernames .row {
  min-width: 0;
}

.edit-bot-username-order {
  display: flex;
  flex: 0 0 auto;
}

.disabled {
  pointer-events: none;
  opacity: .6;
}
</style>
