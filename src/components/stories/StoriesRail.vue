<script setup>
import {i18n} from '@lib/langPack';
import {toastNew} from '@components/toast';
import backend from '@backend';
import {onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';

const props = defineProps({
  store: {type: Object, required: true},
  onSelect: {type: Function, required: true}
});
const snapshot = shallowRef(props.store.state);
const list = ref();
let unsubscribe;
const menuPeer = ref();
const busy = ref(false);
const hidden = props.store.hidden;

function openMenu(peer) {
  if(peer.peerId !== backend.session.peekMyId()) menuPeer.value = peer;
}

async function archive(all) {
  const peerId = menuPeer.value.peerId;
  busy.value = true;
  try {
    if(all) await backend.stories.setAllArchived(!hidden);
    else await backend.stories.setArchived(peerId, !hidden);
    menuPeer.value = undefined;
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    busy.value = false;
  }
}

function select(peer) {
  props.onSelect(peer, list.value?.querySelector(`[data-peer-id="${peer.peerId}"]`));
}

onMounted(() => {
  unsubscribe = props.store.subscribe(next => snapshot.value = {...next});
  void props.store.load();
});

onBeforeUnmount(() => {
  unsubscribe?.();
});
</script>

<template lang="pug">
.stories-rail(
  data-testid="stories-rail"
  ref="list"
  :class="{'is-ready': snapshot.ready, 'is-empty': !snapshot.peers.length}"
  :aria-hidden="!snapshot.peers.length || undefined"
)
  .story-archive-actions(v-if="menuPeer" role="group" @keydown.esc="menuPeer = undefined")
    button.btn-menu-item(type="button" :disabled="busy" @click="archive(false)") {{ i18n(hidden ? 'Story.Restore' : 'Story.Hide', [menuPeer.title]).textContent }}
    button.btn-menu-item(type="button" :disabled="busy" @click="archive(true)") {{ i18n(hidden ? 'Story.RestoreAll' : 'Story.HideAll').textContent }}
    button.btn-icon(type="button" :aria-label="i18n('Cancel').textContent" @click="menuPeer = undefined") ×
  button.stories-rail-item(
    v-for="peer in snapshot.peers"
    :key="peer.peerId"
    type="button"
    :data-peer-id="peer.peerId"
    v-show="!menuPeer"
    @click="select(peer)"
    @contextmenu.prevent="openMenu(peer)"
    @keydown.shift.f10.prevent="openMenu(peer)"
  )
    .stories-rail-avatar(:class="{'is-read': peer.maxReadId && peer.stories?.at(-1)?.id <= peer.maxReadId}")
      img(v-if="peer.previewUrl" :src="peer.previewUrl" alt="")
      span(v-else) {{ peer.title || peer.name || '•' }}
    span.story-live(v-if="peer.stories.some(item => backend.model.story.liveStream(item))") {{ i18n('Story.Live').textContent }}
    span.stories-rail-name {{ peer.peerId === 0 ? 'My Story' : (peer.title || peer.name || 'Story') }}
</template>

<style scoped>
.story-archive-actions {
  display: grid;
  grid-template-columns: 1fr auto;
  width: 100%;
}
.story-archive-actions .btn-icon { grid-column: 2; grid-row: 1 / span 2; }
.stories-rail {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--ds-space-2);
  min-height: var(--ds-size-92);
  overflow: hidden;
  padding: var(--ds-space-1-5);
  opacity: 1;
  transition: min-height var(--ds-duration-md) ease, max-height var(--ds-duration-md) ease, padding var(--ds-duration-md) ease, opacity var(--ds-duration-md) ease;
}
.stories-rail.is-empty {
  height: 0;
  min-height: 0;
  max-height: 0;
  padding: 0;
  margin: 0;
  overflow: hidden;
  opacity: 0;
  pointer-events: none;
}
.story-live {
  position: absolute;
  top: var(--ds-space-10);
  color: var(--ds-color-white);
  background: var(--danger-color);
  border-radius: var(--ds-radius-pill);
  font-size: var(--ds-text-xs);
  padding-inline: var(--ds-space-2);
}
.stories-rail-item { position: relative; display:grid; flex:0 0 var(--ds-size-68); gap: var(--ds-space-1); justify-items:center; border:0; color:var(--primary-text-color); background:transparent; cursor:pointer; }
.stories-rail-avatar { display:grid; width:var(--ds-space-13-5); height:var(--ds-space-13-5); place-items:center; overflow:hidden; border:var(--ds-border-width-medium) solid var(--accent-color, var(--ds-premium-accent)); border-radius: var(--ds-radius-round); background:var(--secondary-bg-color, var(--ds-viewer-surface-hover)); font-size: var(--ds-text-2xl); }
.stories-rail-avatar.is-read { border-color:var(--secondary-text-color, var(--ds-viewer-text-faint)); }
.stories-rail-avatar img { width:100%; height:100%; object-fit:cover; }
.stories-rail-name { max-width:var(--ds-size-68); overflow:hidden; font-size: var(--ds-text-xs); text-overflow:ellipsis; white-space:nowrap; }
</style>

