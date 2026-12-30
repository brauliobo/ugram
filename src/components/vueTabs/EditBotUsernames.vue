<script setup>
import {ref, shallowRef} from 'vue';
import {createI18nAdapter} from '@/vue/adapters';
import Icon from '@/vue/common/display/Icon.vue';
import Row from '@/vue/common/layout/Row.vue';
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
      Row.edit-bot-username-row(
        v-for="(username, index) in usernames"
        :key="username.username"
        single-line
        role="button"
        tabindex="0"
        :title="`@${username.username}`"
        :subtitle="status(username)"
        :disabled="busyUsername === username.username"
        :class="{'is-clickable': busyUsername !== username.username, disabled: busyUsername === username.username}"
        :test-id="`edit-bot-secondary-${username.username}`"
        @click="activate(username)"
        @keydown.enter.prevent="activate(username)"
        @keydown.space.prevent="activate(username)"
      )
        template(#leading="")
          .edit-bot-username-badge.avatar-gradient
            Icon(name="link" size="lg")
        template(v-if="username.active && !username.editable" #trailing="")
          .edit-bot-username-order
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
.edit-bot-username-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: var(--ds-space-10);
  height: var(--ds-space-10);
  border-radius: var(--ds-radius-round);
  color: var(--ds-color-white);
}

.edit-bot-username-order {
  display: flex;
  flex: 0 0 auto;
}

.disabled {
  pointer-events: none;
}
</style>
