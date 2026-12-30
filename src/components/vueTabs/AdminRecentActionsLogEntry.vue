<script setup>
import {computed} from 'vue';
import Icon from '@/vue/common/display/Icon.vue';
import Stack from '@/vue/common/layout/Stack.vue';
import AdminRecentActionsValue from '@components/vueTabs/AdminRecentActionsValue.vue';
import AdminRecentActionsPeer from '@components/vueTabs/AdminRecentActionsPeer.vue';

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
  if(event.target.closest('.interactable')) return;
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
.admin-log-entry(
  data-testid="admin-recent-actions-log-entry"
  :data-expanded="expanded ? 'true' : 'false'"
  @click="onEntryClick"
)
  Stack.admin-log-header(direction="row" gap="sm" align="center")
    Icon(:name="entry.icon" size="lg" :class="'tgico-' + entry.icon")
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
    .admin-log-group
      .admin-log-peer-title
        button.admin-log-peer-title-btn.interactable(
          type="button"
          data-testid="admin-recent-actions-actor"
          @click="onPeerTitleClick"
        )
          .admin-log-peer-title-click-area
          AdminRecentActionsPeer(:peer-id="actorPeerId" :presentation="presentation")
      .admin-log-message(v-show="!expanded" data-testid="admin-recent-actions-log-message")
        AdminRecentActionsValue(:presentation="presentation" :value="entry.model.actionText" @intent="onIntent")
    time.admin-log-date(:datetime="dateTime") {{ formattedDate }}
  .admin-log-expandable-wrapper(v-if="expanded")
    .admin-log-expandable
      .admin-log-expandable-title
        AdminRecentActionsValue(
          v-for="(value, index) in entry.model.expandable"
          :key="index"
          :presentation="presentation"
          :value="value"
          @intent="onIntent"
        )
</template>

<style scoped>
.admin-log-entry {
  border-radius: var(--ds-radius-lg-xl);
  background-color: var(--surface-color);
  border: var(--ds-border-width-hairline) solid var(--ds-black-08);
  cursor: pointer;
}

.admin-log-entry:hover:not(:has(.interactable:hover)) {
  background-color: hsl(from var(--surface-color) h s calc(l - 3));
}

:global(.night) .admin-log-entry {
  border-color: var(--ds-white-03);
}

:global(.night) .admin-log-entry:hover:not(:has(.interactable:hover)) {
  background-color: hsl(from var(--surface-color) h s calc(l + 5));
}

.admin-log-header {
  padding: var(--ds-space-2-5) var(--ds-space-3);
}

.admin-recent-actions-actor-avatar {
  --admin-peer-avatar-size: var(--ds-space-8);
  display: flex;
  min-width: var(--ds-space-8);
  cursor: pointer;
  border: 0;
  padding: 0;
  background: transparent;
}

.admin-recent-actions-actor-avatar :deep(.admin-recent-actions-peer-title) {
  display: none;
}

.admin-log-group {
  flex: 1;
  min-width: 0;
}

.admin-log-peer-title {
  overflow: hidden;
  text-overflow: ellipsis;
  font-weight: var(--ds-weight-semibold);
  white-space: nowrap;
  font-size: var(--ds-text-md);
  line-height: var(--ds-leading-ratio-tight);
  padding: var(--ds-space-0-5) var(--ds-space-1);
  border-radius: var(--ds-radius-sm);
}

.admin-log-peer-title-btn {
  position: relative;
  display: inline-flex;
  border: 0;
  padding: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.admin-log-peer-title-click-area {
  position: absolute;
  --x-offset: calc(var(--ds-space-1) * -1);
  --y-offset: calc(var(--ds-space-0-5) * -1);
  top: var(--y-offset);
  left: var(--x-offset);
  right: var(--x-offset);
  bottom: var(--y-offset);
  border-radius: var(--ds-radius-sm);
}

.admin-log-peer-title-btn:hover .admin-log-peer-title-click-area {
  background-color: var(--ds-black-08);
}

:global(.night) .admin-log-peer-title-btn:hover .admin-log-peer-title-click-area {
  background-color: var(--ds-white-12);
}

.admin-log-message {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: var(--ds-text-md);
  color: var(--secondary-text-color);
  line-height: var(--ds-leading-ratio-tight);
  padding-top: var(--ds-space-0-5);
  padding-left: var(--ds-space-1);
}

.admin-log-date {
  font-size: var(--ds-text-base);
  line-height: var(--ds-leading-none);
  opacity: var(--ds-opacity-disabled);
  font-weight: var(--ds-weight-extralight);
}

.admin-log-expandable-wrapper {
  overflow: hidden;
}

.admin-log-expandable {
  font-size: var(--ds-text-xl);
  padding: var(--ds-space-2) var(--ds-space-3) var(--ds-space-3);
  border-top: var(--ds-border-width-hairline) solid var(--background-color);
}

.admin-log-expandable-title {
  padding: 0 var(--ds-space-0-5);
}
</style>
