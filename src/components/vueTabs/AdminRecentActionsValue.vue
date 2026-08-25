<script setup>
import {computed, onBeforeUnmount, ref, watchEffect} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import diffStyles from '@components/sidebarRight/tabs/adminRecentActions/logDiff.module.scss';
import keyValueStyles from '@components/sidebarRight/tabs/adminRecentActions/keyValuePair.module.scss';
import previewStyles from '@components/sidebarRight/tabs/adminRecentActions/previewMessageButtons.module.scss';

const props = defineProps({
  bridge: {type: Object, required: true},
  value: {type: Object, required: false}
});
const emit = defineEmits(['intent']);
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const peerTitle = ref('');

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

watchEffect((onCleanup) => {
  const value = props.value;
  if(value?.kind !== 'peer' && value?.kind !== 'peer-title') {
    peerTitle.value = '';
    return;
  }
  let active = true;
  peerTitle.value = String(value.peerId);
  void Promise.resolve(props.bridge.getPeerTitle(value.peerId)).then((title) => {
    if(active) peerTitle.value = title;
  });
  onCleanup(() => active = false);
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
  AdminRecentActionsValue(:bridge="bridge" :value="value.label" @intent="activate")
  span(:class="keyValueStyles.Value") {{ peerTitle }}

button.admin-log-peer-title.interactable(
  v-else-if="value?.kind === 'peer-title'"
  type="button"
  :class="[keyValueStyles.Container, value.intent && keyValueStyles.hoverable]"
  @click.stop="activate(value.intent)"
) {{ peerTitle }}

span.admin-log-topic(v-else-if="value?.kind === 'topic'") {{ value.topic.title }}

span.admin-log-photo(
  v-else-if="value?.kind === 'photo'"
  role="img"
  :aria-label="i18n.t('AttachPhoto')"
) 🖼

span(v-else-if="value?.kind === 'key-value'" :class="keyValueStyles.Container")
  AdminRecentActionsValue(:bridge="bridge" :value="value.label" @intent="activate")
  span(:class="keyValueStyles.Value")
    AdminRecentActionsValue(:bridge="bridge" :value="value.value" @intent="activate")

div(v-else-if="value?.kind === 'diff'" :class="[diffStyles.Container, value.vertical && diffStyles.vertical]")
  .admin-log-diff-block(v-if="value.added.length" :class="[diffStyles.Block, diffStyles.added]")
    span(:class="[diffStyles.Border, diffStyles.added]")
    div(v-for="(item, index) in value.added" :key="index" :class="diffStyles.Content")
      AdminRecentActionsValue(:bridge="bridge" :value="item" @intent="activate")
  .admin-log-diff-block(v-if="value.removed.length" :class="[diffStyles.Block, diffStyles.removed]")
    span(:class="[diffStyles.Border, diffStyles.removed]")
    div(v-for="(item, index) in value.removed" :key="index" :class="diffStyles.Content")
      AdminRecentActionsValue(:bridge="bridge" :value="item" @intent="activate")

button.interactable(
  v-else-if="value?.kind === 'message-preview'"
  type="button"
  :class="[previewStyles.Button, value.tone === 'added' ? previewStyles.added : previewStyles.removed]"
  @click.stop="activate(value.intent)"
)
  AdminRecentActionsValue(:bridge="bridge" :value="value.label" @intent="activate")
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
  font-weight: 500;
}

.admin-log-photo {
  display: grid;
  place-items: center;
  min-height: 5rem;
  border-radius: .5rem;
  background: var(--surface-color);
  font-size: 2rem;
}

.admin-log-diff-block + .admin-log-diff-block {
  margin-top: .25rem;
}
</style>
