<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import SidebarSuggestionBanner from '@/vue/sidebar/SidebarSuggestionBanner.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  kind: {type: String, required: true}
});
const i18n = createI18nAdapter();
const lifecycle = createAdapterLifecycle();
const languageVersion = ref(0);
const snapshot = ref(props.controller.getSnapshot());
const config = computed(() => {
  languageVersion.value;
  const values = {
    frozen: {emoji: '🚫', subtitle: 'Suggestion.Frozen.Subtitle', title: 'Suggestion.Frozen.Title'},
    notifications: {emoji: '🔔', subtitle: 'Suggestion.Notifications.Subtitle', title: 'Suggestion.Notifications'},
    passkey: {emoji: '🔑', subtitle: 'Suggestion.PasskeySetup.Subtitle', title: 'Suggestion.PasskeySetup'}
  };
  const value = values[props.kind] || values.notifications;
  return {
    closable: props.kind !== 'frozen',
    closeLabel: i18n.t('Close'),
    emoji: value.emoji,
    subtitle: i18n.t(value.subtitle),
    title: i18n.t(value.title, [value.emoji])
  };
});

function activate() {
  void props.controller.activate(props.kind);
}

function dismiss() {
  props.controller.dismiss(props.kind);
}

i18n.subscribe(() => languageVersion.value++, lifecycle);
const unsubscribe = props.controller.subscribe((next) => snapshot.value = next);
onBeforeUnmount(() => {
  unsubscribe();
  lifecycle.dispose();
});
</script>

<template lang="pug">
SidebarSuggestionBanner(
  :closable="config.closable"
  :close-label="config.closeLabel"
  :collapsed="snapshot.collapsed"
  :emoji="config.emoji"
  :subtitle="config.subtitle"
  :title="config.title"
  @activate="activate"
  @close="dismiss"
)
</template>
