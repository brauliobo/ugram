<script setup>
import {computed} from 'vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';
import {
  deliveryGlyph,
  formatPendingTargets,
  getJobDeliveries,
  getPendingTimeline,
  timelineGlyph
} from '@/ugram/multimodal/automation/automationDisplay';

const props = defineProps({
  job: {type: Object, required: true},
  expanded: {type: Boolean, default: false},
  formatTimestamp: {type: Function, required: true}
});

const emit = defineEmits(['toggle', 'open-chat', 'open-link', 'cancel']);

const timeline = computed(() => getPendingTimeline(props.job));
const deliveries = computed(() => getJobDeliveries(props.job));
const pendingTargetsText = computed(() => formatPendingTargets(props.job));

function onKeydown(event) {
  if(event.target !== event.currentTarget) return;
  if(event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    emit('toggle');
  }
}
</script>

<template lang="pug">
.ugram-auto-pending-card.is-clickable(
  role="button"
  tabindex="0"
  :aria-expanded="expanded ? 'true' : 'false'"
  :class="{'is-expanded': expanded}"
  :data-pending-job-id="job.id"
  @click="emit('toggle')"
  @keydown="onKeydown"
)
  .ugram-auto-pending-card__head
    span.ugram-auto-pulse-dot(aria-hidden="true")
    span.ugram-auto-pending-card__title Waiting for reply from {{ job.botPeerTitle || `Chat ${job.botPeerId}` }}…
    span.ugram-auto-time {{ formatTimestamp(job.lastStatusAt || job.createdAt) }}
    span.ugram-auto-chevron(
      aria-hidden="true"
      :class="{'is-open': expanded}"
    ) ▾
  .ugram-auto-live-status(v-if="job.lastStatusText" data-live-status="")
    span.ugram-auto-live-status__dot(aria-hidden="true")
    span.ugram-auto-live-status__text {{ job.lastStatusText }}
    span.ugram-auto-live-status__tag live
  .ugram-auto-pending-card__meta
    span(v-if="pendingTargetsText") → {{ pendingTargetsText }}
    span.ugram-auto-pending-card__url(v-if="job.sourceEvent?.url || job.sentText") {{ job.sourceEvent?.url || job.sentText }}

  .ugram-auto-detail(
    v-if="expanded"
    data-live-detail="pending"
    @click.stop
  )
    .ugram-auto-timeline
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
      span.ugram-auto-detail__label Destinations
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

    .ugram-auto-detail__actions
      DsTogglePill(
        variant="subtle"
        size="sm"
        label="Open Chat"
        data-detail-action="open-chat"
        @click="emit('open-chat', job.botPeerId, job.sentMid)"
      )
      DsTogglePill(
        v-if="job.sourceEvent?.url"
        variant="subtle"
        size="sm"
        label="Open Link"
        data-detail-action="open-link"
        @click="emit('open-link', job.sourceEvent.url)"
      )
      DsTogglePill.ugram-auto-pill-danger(
        variant="subtle"
        size="sm"
        label="Cancel Wait"
        data-detail-action="cancel-job"
        @click="emit('cancel', job)"
      )
</template>
