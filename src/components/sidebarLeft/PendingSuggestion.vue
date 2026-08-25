<script setup vapor>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import {getIconContent} from '@components/icon';
import styles from '@components/sidebarLeft/pendingSuggestion.module.scss';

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
    emoji: value.emoji,
    subtitle: i18n.t(value.subtitle),
    title: i18n.t(value.title, [value.emoji])
  };
});

function activate() {
  void props.controller.activate(props.kind);
}

function dismiss(event) {
  event.stopPropagation();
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
template(v-if="snapshot.collapsed")
  button(
    type="button"
    :class="[styles.collapsed, 'hover-effect']"
    :aria-label="config.title"
    data-testid="pending-suggestion-collapsed"
    @click="activate"
  )
    span.emoji(aria-hidden="true") {{ config.emoji }}
.row.row-with-padding.row-clickable.hover-effect(
  v-else
  :class="[styles.suggestion, styles.secondary]"
  role="button"
  tabindex="0"
  :aria-label="config.title"
  data-testid="pending-suggestion"
  @click="activate"
  @keydown.enter.prevent="activate"
  @keydown.space.prevent="activate"
)
  .row-title
    span.text-bold(:class="styles.suggestionTitle") {{ config.title }}
  .row-subtitle
    span(:class="styles.suggestionSubtitle") {{ config.subtitle }}
  button.btn-icon(
    v-if="config.closable"
    type="button"
    :class="styles.close"
    :aria-label="i18n.t('Close')"
    @click="dismiss"
  )
    span.tgico(aria-hidden="true") {{ getIconContent('close') }}
</template>
