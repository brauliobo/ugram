<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import StackedAvatars from '@components/sidebarLeft/StackedAvatars.vue';
import birthdayStyles from '@components/sidebarLeft/birthdaySuggestions.module.scss';
import suggestionStyles from '@components/sidebarLeft/pendingSuggestion.module.scss';

const props = defineProps({
  controller: {type: Object, required: true},
  kind: {type: String, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
const contacts = computed(() => snapshot.value.contactBirthdays?.today || []);
const peerIds = computed(() => contacts.value.slice(0, 3).map(({peerId}) => peerId));
const avatarSize = computed(() => {
  if(contacts.value.length === 1) return snapshot.value.collapsed ? 32 : 36;
  return peerIds.value.length === 3 ? 26 : 30;
});
const title = computed(() => {
  languageVersion.value;
  if(props.kind === 'setup') {
    return i18n.t('Suggestion.BirthdaySetup', ['🎂']);
  }
  return contacts.value.length === 1 ?
    i18n.t('Suggestion.BirthdayContacts.Single', [snapshot.value.firstName]) :
    i18n.t('Suggestion.BirthdayContacts.Multiple', [contacts.value.length]);
});
const subtitle = computed(() => {
  languageVersion.value;
  return i18n.t(props.kind === 'setup' ?
    'Suggestion.BirthdaySetup.Subtitle' :
    'Suggestion.BirthdayContacts.Subtitle');
});
const onActivate = () => props.kind === 'setup' ?
  props.controller.openSetup() :
  props.controller.openBirthdayContacts();
const onDismiss = (event) => {
  event.stopPropagation();
  if(props.kind === 'setup') props.controller.dismissSetup();
  else props.controller.dismissContacts();
};

i18n.subscribe(() => languageVersion.value++, lifecycle);
onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
button.birthday-suggestion-collapsed.hover-effect(
  v-if="snapshot.collapsed"
  type="button"
  :class="[suggestionStyles.collapsed, birthdayStyles.collapsed]"
  :aria-label="title"
  @click="onActivate"
)
  span.birthday-suggestion-emoji(v-if="kind === 'setup'" aria-hidden="true") 🎂
  .birthday-suggestion-avatars(v-else :class="birthdayStyles.avatars")
    StackedAvatars(:peer-ids="peerIds" :avatar-size="avatarSize")
.row.row-with-padding.row-clickable.hover-effect.birthday-suggestion(
  v-else
  :class="[suggestionStyles.suggestion, suggestionStyles.secondary, suggestionStyles.hasClose]"
  role="button"
  tabindex="0"
  :aria-label="title"
  @click="onActivate"
  @keydown.enter.prevent="onActivate"
  @keydown.space.prevent="onActivate"
)
  .row-title
    span.text-bold(:class="suggestionStyles.suggestionTitle") {{ title }}
  .row-subtitle
    span(:class="suggestionStyles.suggestionSubtitle") {{ subtitle }}
  .row-media.row-media-abitbigger(v-if="kind === 'contacts'" :class="birthdayStyles.media")
    .birthday-suggestion-avatars(:class="birthdayStyles.avatars")
      StackedAvatars(:peer-ids="peerIds" :avatar-size="avatarSize")
  button.btn-icon.birthday-suggestion-close(
    type="button"
    :class="suggestionStyles.close"
    :aria-label="i18n.t('Close')"
    @click="onDismiss"
  )
    span.tgico(aria-hidden="true") {{ getIconContent('close') }}
</template>

<style scoped>
.birthday-suggestion-collapsed {
  appearance: none;
}

.birthday-suggestion-emoji {
  font-size: var(--ds-text-3xl);
  line-height: 1;
}

.birthday-suggestion {
  position: relative;
  min-height: var(--ds-size-68);
}

.birthday-suggestion-avatars {
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
