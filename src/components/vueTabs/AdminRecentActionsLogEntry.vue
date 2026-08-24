<script setup>import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { getIconContent } from '@components/icon';
import styles from '@components/sidebarRight/tabs/adminRecentActions/logEntry.module.scss';
const props = defineProps({
    channelId: { type: [String, Number], required: true },
    log: { type: Object, required: true },
    entry: { type: Object, required: true },
    expanded: { type: Boolean, required: true },
    bridge: { type: Object, required: true }
});
const emit = defineEmits(["toggle"]);
const peerTitleHost = ref();
const messageHost = ref();
const expandedHost = ref();
const dateHost = ref();
let peerTitleCleanup;
let messageCleanup;
let expandedCleanup;
function renderMessage() {
    if (!messageHost.value)
        return;
    messageCleanup === null || messageCleanup === void 0 ? void 0 : messageCleanup();
    messageCleanup = props.entry.renderMessage(messageHost.value);
}
function renderExpandedContent() {
    expandedCleanup === null || expandedCleanup === void 0 ? void 0 : expandedCleanup();
    expandedCleanup = undefined;
    if (!props.expanded || !props.entry.renderExpandableContent || !expandedHost.value)
        return;
    expandedCleanup = props.entry.renderExpandableContent(expandedHost.value);
}
watch(() => props.expanded, () => void nextTick(renderExpandedContent));
function onEntryClick(event) {
    if (event.target.closest('.interactable'))
        return;
    emit('toggle');
}
function onPeerTitleClick(event) {
    event.stopPropagation();
    void props.bridge.onParticipantClick(props.channelId, props.log.user_id.toPeerId());
}
onMounted(() => {
    if (peerTitleHost.value) {
        peerTitleCleanup = props.bridge.renderPeerTitle(peerTitleHost.value, props.log.user_id.toPeerId());
    }
    renderMessage();
    renderExpandedContent();
    if (dateHost.value)
        dateHost.value.append(props.bridge.formatDate(new Date(props.log.date * 1000)));
});
onBeforeUnmount(() => {
    peerTitleCleanup === null || peerTitleCleanup === void 0 ? void 0 : peerTitleCleanup();
    messageCleanup === null || messageCleanup === void 0 ? void 0 : messageCleanup();
    expandedCleanup === null || expandedCleanup === void 0 ? void 0 : expandedCleanup();
});</script>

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
