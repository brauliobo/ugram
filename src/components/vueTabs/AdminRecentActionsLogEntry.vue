<script setup>import {onBeforeUnmount, onMounted, ref} from 'vue';
import {getIconContent} from '@components/icon';
import AdminRecentActionsValue from '@components/vueTabs/AdminRecentActionsValue.vue';
import styles from '@components/sidebarRight/tabs/adminRecentActions/logEntry.module.scss';
const props = defineProps({
    channelId: {type: [String, Number], required: true},
    log: {type: Object, required: true},
    entry: {type: Object, required: true},
    expanded: {type: Boolean, required: true},
    bridge: {type: Object, required: true}
});
const emit = defineEmits(['toggle']);
const peerTitleHost = ref();
const dateHost = ref();
let peerTitleCleanup;
function onEntryClick(event) {
    if(event.target.closest('.interactable'))
        return;
    emit('toggle');
}
function onPeerTitleClick(event) {
    event.stopPropagation();
    void props.bridge.onParticipantClick(props.channelId, props.log.user_id.toPeerId());
}
function onIntent(intent) {
    void props.bridge.onIntent(intent, props.channelId);
}
onMounted(() => {
    if(peerTitleHost.value) {
        peerTitleCleanup = props.bridge.renderPeerTitle(peerTitleHost.value, props.log.user_id.toPeerId());
    }
    if(dateHost.value)
        dateHost.value.append(props.bridge.formatDate(new Date(props.log.date * 1000)));
});
onBeforeUnmount(() => {
    peerTitleCleanup === null || peerTitleCleanup === void 0 ? void 0 : peerTitleCleanup();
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
      .Message(v-show="!expanded" :class="styles.Message" data-testid="admin-recent-actions-log-message")
        AdminRecentActionsValue(:bridge="bridge" :value="entry.model.actionText" @intent="onIntent")
    .Date(:class="styles.Date" ref="dateHost")
  .ExpandableContentWrapper(v-if="expanded" :class="styles.ExpandableContentWrapper")
    .ExpandableContent(:class="styles.ExpandableContent")
      .ExpandableContentTitle(:class="styles.ExpandableContentTitle")
        AdminRecentActionsValue(
          v-for="(value, index) in entry.model.expandable"
          :key="index"
          :bridge="bridge"
          :value="value"
          @intent="onIntent"
        )
</template>
