<script setup lang="ts">
import {nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {getIconContent} from '@components/icon';
import type {AdminLog} from '@appManagers/appChatsManager';
import styles from '@components/sidebarRight/tabs/adminRecentActions/logEntry.module.scss';
import type {
  AdminRecentActionsBridge,
  AdminRecentActionsRenderedEntry
} from '@components/vueTabs/adminRecentActionsBridge';

const props = defineProps<{
  channelId: ChatId,
  log: AdminLog,
  entry: AdminRecentActionsRenderedEntry,
  expanded: boolean,
  bridge: AdminRecentActionsBridge
}>();

const emit = defineEmits<{
  toggle: []
}>();

const peerTitleHost = ref<HTMLDivElement>();
const messageHost = ref<HTMLDivElement>();
const expandedHost = ref<HTMLDivElement>();
const dateHost = ref<HTMLDivElement>();
let peerTitleCleanup: (() => void) | undefined;
let messageCleanup: (() => void) | undefined;
let expandedCleanup: (() => void) | undefined;

function renderMessage() {
  if(!messageHost.value) return;
  messageCleanup?.();
  messageCleanup = props.entry.renderMessage(messageHost.value);
}

function renderExpandedContent() {
  expandedCleanup?.();
  expandedCleanup = undefined;
  if(!props.expanded || !props.entry.renderExpandableContent || !expandedHost.value) return;
  expandedCleanup = props.entry.renderExpandableContent(expandedHost.value);
}

watch(() => props.expanded, () => void nextTick(renderExpandedContent));

function onEntryClick(event: MouseEvent) {
  if((event.target as HTMLElement).closest('.interactable')) return;
  emit('toggle');
}

function onPeerTitleClick(event: MouseEvent) {
  event.stopPropagation();
  void props.bridge.onParticipantClick(props.channelId, props.log.user_id.toPeerId());
}

onMounted(() => {
  if(peerTitleHost.value) {
    peerTitleCleanup = props.bridge.renderPeerTitle(peerTitleHost.value, props.log.user_id.toPeerId());
  }
  renderMessage();
  renderExpandedContent();
  if(dateHost.value) dateHost.value.append(props.bridge.formatDate(new Date(props.log.date * 1000)));
});

onBeforeUnmount(() => {
  peerTitleCleanup?.();
  messageCleanup?.();
  expandedCleanup?.();
});
</script>

<template lang="pug">
div(
  :class="styles.Container"
  data-testid="admin-recent-actions-log-entry"
  :data-expanded="expanded ? 'true' : 'false'"
  @click="onEntryClick"
)
  .Header(:class="styles.Header")
    .Icon(:class="styles.Icon")
      span.tgico(:class="'tgico-' + entry.icon") {{ getIconContent(entry.icon) }}
    .Group(:class="styles.Group")
      .PeerTitle(:class="styles.PeerTitle")
        .PeerTitleText(:class="[styles.PeerTitleText, 'interactable']" @click="onPeerTitleClick")
          .PeerTitleTextClickArea(:class="styles.PeerTitleTextClickArea")
          .peer-title-host(ref="peerTitleHost")
      .Message(v-show="!expanded" :class="styles.Message" ref="messageHost" data-testid="admin-recent-actions-log-message")
    .Date(:class="styles.Date" ref="dateHost")
  .ExpandableContentWrapper(v-if="expanded" :class="styles.ExpandableContentWrapper")
    .ExpandableContent(:class="styles.ExpandableContent")
      .ExpandableContentTitle(:class="styles.ExpandableContentTitle" ref="expandedHost")
</template>
