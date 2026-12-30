<script setup>
import {onMounted, ref, watch} from 'vue';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {
  filterProfileAboutEntities,
  getProfileAboutEntityPolicy
} from './profilePresentation';

const props = defineProps({
  text: {type: String, default: ''},
  peer: {type: Object, default: undefined},
  middleware: {type: [Function, Object], default: undefined},
  testId: {type: String, default: undefined}
});

const hostEl = ref();

function renderAbout() {
  const host = hostEl.value;
  if(!host) return;
  const text = String(props.text || '');
  if(!text) {
    host.replaceChildren();
    return;
  }
  const policy = getProfileAboutEntityPolicy(props.peer);
  const entities = filterProfileAboutEntities(parseEntities(text), props.peer);
  const fragment = wrapRichText(text, {
    entities,
    middleware: props.middleware,
    whitelistedDomains: policy.whitelistedDomains
  });
  host.replaceChildren(fragment);
}

function getAboutWatchSignature() {
  const peer = props.peer;
  const isChat = peer?._ === 'chat';
  const isChannel = peer?._ === 'channel';
  const isBroadcast = isChannel && Boolean(peer?.pFlags?.broadcast);
  const isAnyGroup = isChat || (isChannel && Boolean(peer?.pFlags?.megagroup));
  const isBot = peer?._ === 'user' && Boolean(peer?.pFlags?.bot);
  const isPremium = peer?._ === 'user' && Boolean(peer?.pFlags?.premium);
  return `${String(props.text || '')}\0${peer?._ || ''}:${peer?.id ?? ''}:${isBroadcast ? 1 : 0}:${isAnyGroup ? 1 : 0}:${isBot ? 1 : 0}:${isPremium ? 1 : 0}`;
}

onMounted(renderAbout);
watch(getAboutWatchSignature, renderAbout);
</script>

<template lang="pug">
.profile-about-text(ref="hostEl" dir="auto" :data-testid="testId")
</template>

<style scoped>
.profile-about-text {
  color: var(--primary-text-color);
  font-size: var(--ds-text-xl);
  font-weight: var(--ds-weight-regular);
  line-height: var(--ds-leading-ratio-normal);
  white-space: pre-wrap;
  word-break: break-word;
  overflow-wrap: anywhere;
  user-select: text;
  cursor: text;
}

.profile-about-text :deep(a) {
  color: var(--link-color, var(--primary-color));
  text-decoration: none;
  cursor: pointer;
}

.profile-about-text :deep(a:hover) {
  text-decoration: underline;
}
</style>
