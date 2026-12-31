<script setup>
import {onMounted, ref, watch} from 'vue';
import parseEntities from '@lib/richTextProcessor/parseEntities';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';
import {
  filterProfileAboutEntities,
  getProfileAboutEntityPolicy
} from './profilePresentation';
import backend from '@backend';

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
  const isChat = backend.model.peer.isChat(peer) && !backend.model.peer.isForbidden(peer);
  const isChannel = backend.model.peer.isChannel(peer) && !backend.model.peer.isForbidden(peer);
  const isBroadcast = isChannel && backend.model.peer.hasBroadcastFlag(peer);
  const isAnyGroup = isChat || (isChannel && backend.model.peer.isMegagroup(peer));
  const isBot = backend.model.peer.isBot(peer);
  const isPremium = backend.model.peer.isUser(peer) && backend.model.peer.isPremium(peer);
  return `${String(props.text || '')}\0${backend.model.peer.kind(peer)}:${backend.model.peer.isForbidden(peer) ? 1 : 0}:${peer?.id ?? ''}:${isBroadcast ? 1 : 0}:${isAnyGroup ? 1 : 0}:${isBot ? 1 : 0}:${isPremium ? 1 : 0}`;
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
