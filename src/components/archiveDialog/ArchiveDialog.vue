<script setup>
import {computed, onBeforeUnmount, onMounted, ref} from 'vue';
import {getPeer} from '@stores/peers';
import {getIconContent} from '@components/icon';
import I18n from '@lib/langPack';
import formatNumber from '@helpers/number/formatNumber';
import limitSymbols from '@helpers/string/limitSymbols';
import backend from '@backend';

const props = defineProps({
  state: {type: Object, required: true},
  controls: {type: Object, required: true}
});
const revision = ref(0);
let unsubscribe;
const snapshot = computed(() => {
  revision.value;
  return props.state.getSnapshot();
});
const dialogs = computed(() => snapshot.value.dialogs.slice(0, 10));
const hasStories = computed(() => snapshot.value.segments?.length > 0);
const archiveIcon = getIconContent('archive_filled');

function peerTitle(peerId) {
  const peer = getPeer(peerId);
  if(!peer) return I18n.format('HiddenName', true);
  const title = backend.model.peer.title(peer);
  return limitSymbols(title, 20, 20);
}

onMounted(() => {
  unsubscribe = props.state.subscribe(() => revision.value++);
});
onBeforeUnmount(() => unsubscribe?.());

const archiveTarget = ref();
</script>

<template lang="pug">
.archive-dialog-surface(
  data-testid="native-archive-dialog"
  :class="{'archive-dialog-with-stories': hasStories && !snapshot.collapsed, 'is-collapsed': snapshot.collapsed}"
)
  .archive-dialog-media.row-media.row-media-bigger.dialog-avatar(
    v-if="!snapshot.collapsed"
    ref="archiveTarget"
    @click="props.controls.openStory"
  )
    .archive-dialog-media-content
      span.tgico(aria-hidden="true") {{ archiveIcon }}
  .row-row.row-title-row.dialog-title
    .archive-dialog-title.row-title.no-wrap {{ I18n.format('ArchivedChats', true) }}
    span.archive-dialog-unread-badge.badge.identity-circle.badge-18(v-if="snapshot.collapsed && snapshot.totalUnreadCount > 0")
      span.identity-glyph {{ formatNumber(snapshot.totalUnreadCount, 1) }}
  .row-row.row-subtitle-row.dialog-subtitle(v-if="!snapshot.collapsed")
    .archive-dialog-subtitle.row-subtitle.no-wrap
      template(v-for="(dialog, index) in dialogs" :key="dialog.peerId")
        span(:class="{'is-unread': backend.model.dialog.unreadCount(dialog) > 0}") {{ peerTitle(dialog.peerId) }}
        template(v-if="index < dialogs.length - 1") ,&nbsp;
    span.archive-dialog-unread-badge.badge.identity-circle.badge-18(v-if="snapshot.totalUnreadCount > 0")
      span.identity-glyph {{ formatNumber(snapshot.totalUnreadCount, 1) }}
</template>

<style scoped>
.archive-dialog-surface {
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: 100%;
  min-width: 0;
}
.archive-dialog-media {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  top: var(--ds-pct-50);
  transform: translateY(var(--ds-pct-neg-50));
}
.archive-dialog-media-content {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  font-size: var(--ds-text-4xl);
}
.row-title-row,
.row-subtitle-row {
  width: 100%;
  min-width: 0;
  gap: var(--ds-space-2);
}
.archive-dialog-title,
.archive-dialog-subtitle {
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.archive-dialog-title {
  font-weight: var(--font-weight-bold, var(--ds-weight-medium));
}
.archive-dialog-subtitle .is-unread {
  color: var(--primary-text-color);
}
.archive-dialog-surface.is-collapsed .row-title-row {
  align-items: center;
}
.archive-dialog-surface.is-collapsed .archive-dialog-title {
  font-size: var(--ds-text-sm);
  font-weight: var(--ds-weight-medium);
  color: var(--secondary-text-color);
  opacity: var(--ds-opacity-high);
  transition: opacity var(--ds-duration-fast) ease, color var(--ds-duration-fast) ease;
}
.archive-dialog-surface.is-collapsed:hover .archive-dialog-title {
  opacity: 1;
  color: var(--primary-text-color);
}
.archive-dialog-surface.is-collapsed .archive-dialog-unread-badge {
  --size: var(--ds-space-4-5);
  --padding: var(--ds-space-1-5);
  font-size: var(--ds-text-xs);
  font-weight: var(--ds-weight-medium);
  color: var(--secondary-text-color);
  background-color: var(--light-filled-secondary-text-color, var(--light-secondary-text-color));
}
.archive-dialog-unread-badge {
  margin-inline-start: auto;
  flex: 0 0 auto;
}
</style>
