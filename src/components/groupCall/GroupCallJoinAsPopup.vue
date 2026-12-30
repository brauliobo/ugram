<script setup>
import {onBeforeUnmount, onMounted, ref} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import SessionAvatar from '@components/vueTabs/SessionAvatar.vue';
import getPeerTitle from '@components/wrappers/getPeerTitle';
import {getIconContent} from '@components/icon';
import {getPeerDisplayName} from '@helpers/peerDisplayName';
import apiManagerProxy from '@lib/apiManagerProxy';
import StandardCheckbox from '@/vue/common/StandardCheckbox.vue';

const props = defineProps({
  controller: {type: Object, required: true},
  popupProps: {type: Object, required: true}
});
const lifecycle = createAdapterLifecycle();
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const options = props.popupProps.options;
const selectedPeerId = ref(options.selectedPeerId);
const remember = ref(options.remember !== false);
const busy = ref(false);

function peerId(peer) {
  return peer.peerId ?? peer;
}

function createInitialTitles() {
  const initial = new Map();
  for(const peer of options.peers || []) {
    const id = peerId(peer);
    const cachedPeer = apiManagerProxy.getPeer?.(id);
    const displayName = getPeerDisplayName(cachedPeer, {fallback: ''});
    if(displayName) {
      initial.set(String(id), displayName);
    }
  }
  return initial;
}

const titles = ref(createInitialTitles());

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function titleFor(peer) {
  const id = peerId(peer);
  return titles.value.get(String(id)) || String(id);
}

async function loadTitles() {
  const missingPeers = (options.peers || []).filter((peer) => !titles.value.has(String(peerId(peer))));
  if(!missingPeers.length) return;
  const resolved = await Promise.all(missingPeers.map(async(peer) => {
    const id = peerId(peer);
    try {
      const title = await getPeerTitle({
        managers: props.controller.managers,
        peerId: id,
        plainText: true,
        useManagers: true
      });
      return [String(id), title || String(id)];
    }
    catch(error) {
      void error;
      return undefined;
    }
  }));
  if(lifecycle.disposed) return;
  let changed = false;
  const next = new Map(titles.value);
  for(const entry of resolved) {
    if(entry && next.get(entry[0]) !== entry[1]) {
      next.set(entry[0], entry[1]);
      changed = true;
    }
  }
  if(changed) {
    titles.value = next;
  }
}

async function choose() {
  if(busy.value || selectedPeerId.value === undefined) return;
  busy.value = true;
  await options.onSelect(selectedPeerId.value, remember.value);
}

onMounted(() => {
  i18n.subscribe(() => languageVersion.value++, lifecycle);
  void loadTitles();
});

onBeforeUnmount(() => {
  lifecycle.dispose();
});
</script>

<template lang="pug">
section.group-call-join-as(data-testid="group-call-join-as-popup")
  header.group-call-join-as__header
    button.btn-icon(type="button" :aria-label="t('Close')" @click="props.controller.requestClose()")
      span.tgico(aria-hidden="true") {{ getIconContent('close') }}
    h2.popup-title {{ t(options.titleLangKey || 'VoiceChat.JoinAs.Title') }}
  p.group-call-join-as__about {{ t(options.aboutLangKey || 'VoiceChat.JoinAs.About') }}
  .group-call-join-as__list(role="radiogroup" :aria-label="t('VoiceChat.JoinAs.Title')")
    button.group-call-join-as__row(
      v-for="peer in options.peers"
      :key="String(peerId(peer))"
      type="button"
      role="radio"
      :aria-checked="String(selectedPeerId) === String(peerId(peer))"
      :class="{selected: String(selectedPeerId) === String(peerId(peer))}"
      @click="selectedPeerId = peerId(peer)"
    )
      SessionAvatar(:peer-id="peerId(peer)" :size="44" :middleware="controller.middleware")
      span.group-call-join-as__copy
        strong {{ titleFor(peer) }}
        small(v-if="peer.status") {{ peer.status }}
      span.tgico.group-call-join-as__check(v-if="String(selectedPeerId) === String(peerId(peer))" aria-hidden="true") {{ getIconContent('check') }}
  StandardCheckbox.group-call-join-as__remember(
    v-model="remember"
    :label="t('VoiceChat.JoinAs.Remember')"
  )
  footer.group-call-join-as__footer
    button.btn-primary(type="button" :disabled="busy || selectedPeerId === undefined" @click="choose") {{ t('Continue') }}
</template>

<style scoped>
.group-call-join-as { min-width: min(var(--ds-size-384), 92vw); max-width: var(--ds-size-420); padding: 0 var(--ds-space-4) var(--ds-space-4); }
.group-call-join-as__header { display: flex; align-items: center; gap: var(--ds-space-2); padding: var(--ds-space-3) 0; }
.group-call-join-as__header .popup-title { flex: 1; margin: 0; text-align: center; }
.group-call-join-as__about { margin: 0 var(--ds-space-4) var(--ds-space-3); color: var(--secondary-text-color); font-size: var(--ds-text-md); text-align: center; }
.group-call-join-as__list { display: flex; flex-direction: column; gap: var(--ds-space-1); max-height: min(var(--ds-size-384), 52vh); overflow-y: auto; }
.group-call-join-as__row { display: flex; align-items: center; gap: var(--ds-space-3); width: 100%; padding: var(--ds-space-2) var(--ds-space-2-5); border: 0; border-radius: var(--ds-radius-md-lg); background: transparent; color: inherit; text-align: start; }
.group-call-join-as__row:hover, .group-call-join-as__row.selected { background: var(--hover-color); }
.group-call-join-as__copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: var(--ds-space-0-5); }
.group-call-join-as__copy strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.group-call-join-as__copy small { color: var(--secondary-text-color); }
.group-call-join-as__check { color: var(--primary-color); }
.group-call-join-as__remember { display: flex; align-items: center; gap: var(--ds-space-2); margin: var(--ds-space-3) var(--ds-space-1); color: var(--secondary-text-color); font-size: var(--ds-text-base); }
.group-call-join-as__footer { display: flex; justify-content: flex-end; padding-top: var(--ds-space-1); }
</style>
