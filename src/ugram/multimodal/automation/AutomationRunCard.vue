<script setup>
import {computed} from 'vue';
import DsBadge from '@/vue/common/DsBadge.vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';
import {
  deliveryGlyph,
  getRunChatTarget,
  getRunDeliveries,
  getRunTimeline,
  statusLabel,
  statusTone,
  timelineGlyph
} from '@/ugram/multimodal/automation/automationDisplay';

const props = defineProps({
  run: {type: Object, required: true},
  linkedJob: {type: Object, default: null},
  expanded: {type: Boolean, default: false},
  canRetry: {type: Boolean, default: false},
  formatTimestamp: {type: Function, required: true},
  triggerLabel: {type: Function, required: true}
});

const emit = defineEmits(['toggle', 'delete', 'open-chat', 'open-link', 'cancel-job', 'retry']);

const timeline = computed(() => getRunTimeline(props.run, props.linkedJob, props.triggerLabel));
const deliveries = computed(() => getRunDeliveries(props.run, props.linkedJob));
const failedDeliveries = computed(() => deliveries.value.filter((d) => d.status === 'failed' && d.error));
const chatTarget = computed(() => getRunChatTarget(props.run, props.linkedJob));

function onKeydown(event) {
  if(event.target !== event.currentTarget) return;
  if(event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    emit('toggle');
  }
}
</script>

<template lang="pug">
article.ugram-auto-run-item.ugram-auto-run-card.ds-card.is-clickable(
  role="button"
  tabindex="0"
  :aria-expanded="expanded ? 'true' : 'false'"
  :class="{'is-expanded': expanded}"
  :data-run-id="run.id"
  @click="emit('toggle')"
  @keydown="onKeydown"
)
  .ugram-auto-run-item__top
    DsBadge(:tone="statusTone(run.status)" :text="statusLabel(run.status)")
    span.ugram-auto-run-item__name {{ run.ruleName || 'Automation' }}
    DsBadge(v-if="run.isTest" tone="neutral" text="Test")
    span.ugram-auto-time {{ formatTimestamp(run.finishedAt || run.startedAt) }}
    span.ugram-auto-chevron(
      aria-hidden="true"
      :class="{'is-open': expanded}"
    ) ▾
    button.ugram-auto-run-dismiss(
      type="button"
      aria-label="Dismiss activity"
      title="Dismiss activity"
      data-run-action="delete"
      @click.stop="emit('delete', run)"
    ) ×
  .ugram-auto-live-status(
    v-if="(run.status === 'waiting_reply' || run.status === 'running') && run.lastStatusText"
    data-live-status=""
  )
    span.ugram-auto-live-status__dot(aria-hidden="true")
    span.ugram-auto-live-status__text {{ run.lastStatusText }}
    span.ugram-auto-live-status__tag live
  p.ugram-auto-run-item__summary(v-if="run.url || run.summary") {{ run.url || run.summary }}
  p.ugram-auto-run-item__error(v-if="run.error") {{ run.error }}

  .ugram-auto-detail(
    v-if="expanded"
    data-live-detail="run"
    @click.stop
  )
    .ugram-auto-timeline(v-if="timeline.length > 0")
      .ugram-auto-timeline__item(
        v-for="(step, stepIdx) in timeline"
        :key="`${step.at ?? stepIdx}-${step.status}-${step.text}`"
      )
        span.ugram-auto-timeline__dot(
          aria-hidden="true"
          :class="`is-${step.status}`"
        ) {{ timelineGlyph(step.status) }}
        .ugram-auto-timeline__body
          span.ugram-auto-timeline__text {{ step.text }}
          span.ugram-auto-live-status__tag(v-if="step.status === 'live'") live
        span.ugram-auto-time(v-if="step.at") {{ formatTimestamp(step.at) }}

    .ugram-auto-deliveries(v-if="deliveries.length > 0")
      span.ugram-auto-detail__label Deliveries
      .ugram-auto-deliveries__list
        DsTogglePill.ugram-auto-delivery-pill(
          v-for="dest in deliveries"
          :key="dest.peerId"
          variant="subtle"
          size="sm"
          :class="`is-${dest.status}`"
          :label="`${deliveryGlyph(dest.status)} ${dest.title || `Chat ${dest.peerId}`}`"
          :data-delivery-peer="dest.peerId"
          :data-delivery-status="dest.status"
          @click="emit('open-chat', dest.peerId, null)"
        )
      .ugram-auto-delivery-errors(v-if="failedDeliveries.length > 0")
        p.ugram-auto-delivery-error(
          v-for="dest in failedDeliveries"
          :key="dest.peerId"
        ) {{ dest.title || `Chat ${dest.peerId}` }}: {{ dest.error }}

    .ugram-auto-detail__actions
      DsTogglePill(
        v-if="chatTarget"
        variant="subtle"
        size="sm"
        label="Open Chat"
        data-detail-action="open-chat"
        @click="emit('open-chat', chatTarget.peerId, chatTarget.msgId)"
      )
      DsTogglePill(
        v-if="run.url"
        variant="subtle"
        size="sm"
        label="Open Link"
        data-detail-action="open-link"
        @click="emit('open-link', run.url)"
      )
      DsTogglePill.ugram-auto-pill-danger(
        v-if="linkedJob"
        variant="subtle"
        size="sm"
        label="Cancel Wait"
        data-detail-action="cancel-job"
        @click="emit('cancel-job', linkedJob)"
      )
      DsTogglePill(
        v-if="canRetry"
        variant="subtle"
        size="sm"
        label="Retry"
        data-detail-action="retry-run"
        @click="emit('retry', run)"
      )
</template>
