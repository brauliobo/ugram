<script setup>
import {computed, onBeforeUnmount, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import AdminRecentActionsPeer from '@components/vueTabs/AdminRecentActionsPeer.vue';
import diffStyles from '@components/sidebarRight/tabs/adminRecentActions/logDiff.module.scss';
import keyValueStyles from '@components/sidebarRight/tabs/adminRecentActions/keyValuePair.module.scss';
import previewStyles from '@components/sidebarRight/tabs/adminRecentActions/previewMessageButtons.module.scss';

const props = defineProps({
  presentation: {type: Object, required: true},
  value: {type: Object, required: false}
});
const emit = defineEmits(['intent']);
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);

i18n.subscribe(() => languageVersion.value++, lifecycle);

const textValue = computed(() => {
  languageVersion.value;
  if(!props.value) return '';
  if(props.value.kind === 'i18n') return i18n.t(props.value.key, props.value.args);
  if(props.value.kind === 'plain' || props.value.kind === 'rich-text') return props.value.text;
  if(props.value.kind === 'duration') {
    return props.value.parts.map((part) => i18n.t(part.key, [part.value])).join(' ');
  }
  return '';
});

function activate(intent) {
  if(intent) emit('intent', intent);
}

onBeforeUnmount(() => lifecycle.dispose());
</script>

<template lang="pug">
span(v-if="['i18n', 'plain', 'rich-text', 'duration'].includes(value?.kind)") {{ textValue }}

button.admin-log-peer.interactable(
  v-else-if="value?.kind === 'peer'"
  type="button"
  :class="[keyValueStyles.Container, keyValueStyles.hoverable]"
  @click.stop="activate(value.intent)"
)
  AdminRecentActionsValue(:presentation="presentation" :value="value.label" @intent="activate")
  AdminRecentActionsPeer(:peer-id="value.peerId" :presentation="presentation" :class="keyValueStyles.Value")

button.admin-log-peer-title.interactable(
  v-else-if="value?.kind === 'peer-title'"
  type="button"
  :class="[keyValueStyles.Container, value.intent && keyValueStyles.hoverable]"
  @click.stop="activate(value.intent)"
)
  AdminRecentActionsPeer(:peer-id="value.peerId" :presentation="presentation")

span.admin-log-topic(v-else-if="value?.kind === 'topic'") {{ value.topic.title }}

span.admin-log-photo(
  v-else-if="value?.kind === 'photo'"
  role="img"
  :aria-label="i18n.t('AttachPhoto')"
) 🖼

span(v-else-if="value?.kind === 'key-value'" :class="keyValueStyles.Container")
  AdminRecentActionsValue(:presentation="presentation" :value="value.label" @intent="activate")
  span(:class="keyValueStyles.Value")
    AdminRecentActionsValue(:presentation="presentation" :value="value.value" @intent="activate")

div(v-else-if="value?.kind === 'diff'" :class="[diffStyles.Container, value.vertical && diffStyles.vertical]")
  .admin-log-diff-block(v-if="value.added.length" :class="[diffStyles.Block, diffStyles.added]")
    span(:class="[diffStyles.Border, diffStyles.added]")
    div(v-for="(item, index) in value.added" :key="index" :class="diffStyles.Content")
      AdminRecentActionsValue(:presentation="presentation" :value="item" @intent="activate")
  .admin-log-diff-block(v-if="value.removed.length" :class="[diffStyles.Block, diffStyles.removed]")
    span(:class="[diffStyles.Border, diffStyles.removed]")
    div(v-for="(item, index) in value.removed" :key="index" :class="diffStyles.Content")
      AdminRecentActionsValue(:presentation="presentation" :value="item" @intent="activate")

button.interactable(
  v-else-if="value?.kind === 'message-preview'"
  type="button"
  data-testid="admin-recent-actions-message-navigation"
  :class="[previewStyles.Button, value.tone === 'added' ? previewStyles.added : previewStyles.removed]"
  @click.stop="activate(value.intent)"
)
  AdminRecentActionsValue(:presentation="presentation" :value="value.label" @intent="activate")
</template>

<style scoped>
.admin-log-peer,
.admin-log-peer-title {
  border: 0;
  color: inherit;
  cursor: pointer;
  font: inherit;
}

.admin-log-topic {
  font-weight: var(--ds-weight-medium);
}

.admin-log-photo {
  display: grid;
  place-items: center;
  min-height: var(--ds-size-80);
  border-radius: var(--ds-radius-md);
  background: var(--surface-color);
  font-size: var(--ds-text-5xl);
}

.admin-log-diff-block + .admin-log-diff-block {
  margin-top: var(--ds-space-1);
}
</style>
