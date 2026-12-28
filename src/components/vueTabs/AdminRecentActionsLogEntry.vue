<script setup vapor>import {computed} from 'vue';
import {getIconContent} from '@components/icon';
import AdminRecentActionsValue from '@components/vueTabs/AdminRecentActionsValue.vue';
import AdminRecentActionsPeer from '@components/vueTabs/AdminRecentActionsPeer.vue';
import styles from '@components/sidebarRight/tabs/adminRecentActions/logEntry.module.scss';
const props = defineProps({
    channelId: {type: [String, Number], required: true},
    log: {type: Object, required: true},
    entry: {type: Object, required: true},
    expanded: {type: Boolean, required: true},
    middleware: {type: [Function, Object], required: false},
    navigation: {type: Object, required: true},
    presentation: {type: Object, required: true}
});
const emit = defineEmits(['toggle']);
const actorPeerId = computed(() => props.entry.model.actor.peerId);
const formattedDate = computed(() => props.presentation.formatTimestamp(props.log.date));
const dateTime = computed(() => new Date(props.log.date * 1000).toISOString());
function onEntryClick(event) {
    if(event.target.closest('.interactable'))
        return;
    emit('toggle');
}
function onPeerTitleClick(event) {
    event.stopPropagation();
    void props.navigation.openActor(props.channelId, actorPeerId.value);
}
function onIntent(intent) {
    void props.navigation.handleIntent(intent, props.channelId);
}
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
    button.admin-recent-actions-actor-avatar.interactable(
      type="button"
      data-testid="admin-recent-actions-actor-avatar"
      :aria-label="presentation.getPeer(actorPeerId).title"
      @click="onPeerTitleClick"
    )
      AdminRecentActionsPeer(
        avatar
        :middleware="middleware"
        :peer-id="actorPeerId"
        :presentation="presentation"
        :size="32"
      )
    .Group(:class="styles.Group")
      .PeerTitle(:class="styles.PeerTitle")
        button.PeerTitleText(
          type="button"
          :class="[styles.PeerTitleText, 'interactable']"
          data-testid="admin-recent-actions-actor"
          @click="onPeerTitleClick"
        )
          .PeerTitleTextClickArea(:class="styles.PeerTitleTextClickArea")
          AdminRecentActionsPeer(:peer-id="actorPeerId" :presentation="presentation")
      .Message(v-show="!expanded" :class="styles.Message" data-testid="admin-recent-actions-log-message")
        AdminRecentActionsValue(:presentation="presentation" :value="entry.model.actionText" @intent="onIntent")
    time.Date(:class="styles.Date" :datetime="dateTime") {{ formattedDate }}
  .ExpandableContentWrapper(v-if="expanded" :class="styles.ExpandableContentWrapper")
    .ExpandableContent(:class="styles.ExpandableContent")
      .ExpandableContentTitle(:class="styles.ExpandableContentTitle")
        AdminRecentActionsValue(
          v-for="(value, index) in entry.model.expandable"
          :key="index"
          :presentation="presentation"
          :value="value"
          @intent="onIntent"
        )
</template>

<style scoped>
.admin-recent-actions-actor-avatar {
  --admin-peer-avatar-size: var(--ds-space-8);
  display: flex;
  min-width: var(--ds-space-8);
  cursor: pointer;
  border: 0;
  padding: 0;
  background: transparent;
}

.PeerTitleText {
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
}

.admin-recent-actions-actor-avatar :deep(.admin-recent-actions-peer-title) {
  display: none;
}
</style>
