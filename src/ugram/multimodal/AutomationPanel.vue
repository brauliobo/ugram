<script setup vapor>
import {computed, ref} from 'vue';
import {
  AUTOMATION_TRIGGER_TYPES,
  createEmptyAutomationState,
  normalizeAutomationRule,
  validateAutomationRule
} from '@/ugram/multimodal/automationTemplates';
import {getModeMeta, getSafeElectronHelpers} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';
import AutomationRuleEditor from '@/ugram/multimodal/AutomationRuleEditor.vue';
import TelegramPeerPicker from '@/ugram/multimodal/TelegramPeerPicker.vue';
import DsBadge from '@/vue/common/DsBadge.vue';
import DsSwitch from '@/vue/common/DsSwitch.vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';

const props = defineProps({
  snap: {type: Object, required: true},
  formatTime: {type: Function, default: null}
});

const QUICK_TRIGGER_OPTIONS = [
  {id: 'x.like', label: 'X Like'},
  {id: 'x.bookmark', label: 'X Bookmark'},
  {id: 'reddit.save', label: 'Reddit Save'},
  {id: 'telegram.incoming', label: 'Telegram'},
  {id: 'clipboard.url', label: 'Clipboard'}
];

const QUICK_ACTION_OPTIONS = [
  {id: 'telegram.waitReplyAndForward', label: 'Send → Forward Reply'},
  {id: 'telegram.send', label: 'Send to Chat'},
  {id: 'telegram.forward', label: 'Auto-Forward'}
];

const TRIGGER_LABEL_MAP = AUTOMATION_TRIGGER_TYPES.reduce((acc, item) => {
  acc[item.id] = item.label;
  return acc;
}, {});

const ACTION_LABEL_MAP = QUICK_ACTION_OPTIONS.reduce((acc, item) => {
  acc[item.id] = item.label;
  return acc;
}, {});

const STATUS_LABELS = {
  succeeded: 'Succeeded',
  partial: 'Partial',
  waiting_reply: 'Waiting reply',
  running: 'Running',
  cancelled: 'Cancelled',
  skipped: 'Skipped',
  failed: 'Failed'
};

const STATUS_TONES = {
  succeeded: 'success',
  partial: 'warn',
  waiting_reply: 'warn',
  running: 'warn',
  cancelled: 'neutral',
  failed: 'danger',
  skipped: 'neutral'
};

const editingRule = ref(null);
const builderExpanded = ref(false);
const savingRule = ref(false);
const expandedCards = ref({});

// Compact options-first builder state
const quickTrigger = ref('x.like');
const quickAction = ref('telegram.waitReplyAndForward');
const quickSourcePeer = ref(null);
const quickBotPeer = ref(null);
const quickSendPeer = ref(null);
const quickTargetPeers = ref([]);
const quickDedupe = ref(true);
const quickMediaOnly = ref(true);
const quickDropAuthor = ref(false);
const quickErrors = ref([]);

const automationState = computed(() => props.snap.automationState || createEmptyAutomationState());
const masterEnabled = computed(() => automationState.value.masterEnabled !== false);
const rules = computed(() => (Array.isArray(automationState.value.rules) ? automationState.value.rules : []));
const pendingJobs = computed(() => (Array.isArray(automationState.value.pendingJobs) ? automationState.value.pendingJobs : []));
const pendingRunIds = computed(() => new Set(pendingJobs.value.map((job) => job?.runId).filter(Boolean)));
const runs = computed(() => {
  const list = Array.isArray(automationState.value.runs) ? automationState.value.runs : [];
  if(pendingRunIds.value.size === 0) return list;
  return list.filter((run) => !pendingRunIds.value.has(run?.id));
});
const seenCount = computed(() => Number(automationState.value.seenCount) || 0);
const activeRuleCount = computed(() => rules.value.filter((r) => r.enabled).length);
const telegramPeers = computed(() => (Array.isArray(props.snap.telegramPeers) ? props.snap.telegramPeers : []));
const showBuilder = computed(() => rules.value.length === 0 || builderExpanded.value);

const showMediaOnlyOption = computed(() => (
  quickAction.value === 'telegram.waitReplyAndForward' || quickTrigger.value === 'telegram.incoming'
));
const showDropAuthorOption = computed(() => (
  quickAction.value === 'telegram.waitReplyAndForward' || quickAction.value === 'telegram.forward'
));
const hasPrunableRuns = computed(() => (
  runs.value.filter((r) => r.status !== 'waiting_reply' && r.status !== 'running').length > 5
));

function toggleCardExpanded(key) {
  expandedCards.value = {
    ...expandedCards.value,
    [key]: !expandedCards.value[key]
  };
}

function isCardExpanded(key) {
  return Boolean(expandedCards.value[key]);
}

function onCardKeydown(event, key) {
  if(event.target !== event.currentTarget) return;
  if(event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    toggleCardExpanded(key);
  }
}

function timelineGlyph(status) {
  if(status === 'done') return '✓';
  if(status === 'live') return '●';
  if(status === 'waiting') return '◷';
  if(status === 'warn') return '!';
  if(status === 'error') return '✕';
  return '•';
}

function deliveryGlyph(status) {
  if(status === 'sent') return '✓';
  if(status === 'failed') return '✕';
  return '◷';
}

function getPendingTimeline(job) {
  const entries = Array.isArray(job?.timeline) && job.timeline.length > 0
    ? job.timeline.map((e) => ({...e}))
    : [{
      at: job?.createdAt || null,
      status: 'done',
      text: `Sent to ${job?.botPeerTitle || `Chat ${job?.botPeerId}`}`
    }];

  if(job?.status === 'waiting' || !job?.status) {
    entries.push({
      at: job?.lastStatusAt || job?.createdAt || null,
      status: 'waiting',
      text: job?.mediaOnly !== false ? 'Waiting for media reply…' : 'Waiting for reply…'
    });
  }
  return entries;
}

function getJobDeliveries(job) {
  if(Array.isArray(job?.deliveries) && job.deliveries.length > 0) {
    return job.deliveries;
  }
  if(Array.isArray(job?.targetPeers) && job.targetPeers.length > 0) {
    return job.targetPeers.map((p) => ({
      peerId: p.peerId,
      title: p.title || `Chat ${p.peerId}`,
      status: 'pending',
      error: null
    }));
  }
  if(Array.isArray(job?.targetPeerIds) && job.targetPeerIds.length > 0) {
    return job.targetPeerIds.map((peerId) => ({
      peerId,
      title: `Chat ${peerId}`,
      status: 'pending',
      error: null
    }));
  }
  return [];
}

function findLinkedPendingJob(run) {
  if(!run?.id) return null;
  return pendingJobs.value.find((job) => job.runId === run.id) || null;
}

function getRunTimeline(run) {
  const linkedJob = findLinkedPendingJob(run);
  if(linkedJob) {
    return getPendingTimeline(linkedJob);
  }
  if(Array.isArray(run?.timeline) && run.timeline.length > 0) {
    return run.timeline;
  }
  const fallback = [];
  if(run?.triggerType) {
    fallback.push({
      at: run.startedAt || null,
      status: 'done',
      text: `Triggered from ${triggerLabel(run.triggerType)}`
    });
  }
  if(run?.status === 'waiting_reply') {
    fallback.push({
      at: run.lastStatusAt || run.startedAt || null,
      status: 'waiting',
      text: 'Waiting for chat reply…'
    });
  } else if(run?.status === 'succeeded') {
    fallback.push({
      at: run.finishedAt || run.startedAt || null,
      status: 'done',
      text: 'Completed successfully'
    });
  } else if(run?.error) {
    fallback.push({
      at: run.finishedAt || run.startedAt || null,
      status: run.status === 'partial' ? 'warn' : 'error',
      text: run.error
    });
  }
  return fallback;
}

function getRunDeliveries(run) {
  const linkedJob = findLinkedPendingJob(run);
  if(linkedJob) {
    return getJobDeliveries(linkedJob);
  }
  if(Array.isArray(run?.deliveries) && run.deliveries.length > 0) {
    return run.deliveries;
  }
  return [];
}

function getRunFailedDeliveries(run) {
  return getRunDeliveries(run).filter((d) => d.status === 'failed' && d.error);
}

function getRunChatTarget(run) {
  const linkedJob = findLinkedPendingJob(run);
  if(linkedJob && linkedJob.botPeerId !== null && linkedJob.botPeerId !== undefined) {
    return {peerId: linkedJob.botPeerId, msgId: linkedJob.sentMid ?? null};
  }
  if(run?.botPeerId !== null && run?.botPeerId !== undefined) {
    return {peerId: run.botPeerId, msgId: run.sentMid ?? null};
  }
  if(Array.isArray(run?.steps)) {
    for(const step of run.steps) {
      if(step?.botPeerId !== null && step?.botPeerId !== undefined) {
        return {peerId: step.botPeerId, msgId: step.sentMid ?? null};
      }
      if(step?.peerId !== null && step?.peerId !== undefined) {
        return {peerId: step.peerId, msgId: step.sentMid ?? null};
      }
      if(step?.fromPeerId !== null && step?.fromPeerId !== undefined) {
        return {peerId: step.fromPeerId, msgId: Array.isArray(step.mids) ? (step.mids[0] ?? null) : null};
      }
    }
  }
  return null;
}

function canRetryRun(run) {
  if(!run || !run.ruleId) return false;
  if(run.status !== 'failed' && run.status !== 'partial' && run.status !== 'cancelled') {
    return false;
  }
  return rules.value.some((r) => r.id === run.ruleId);
}

async function openChat(peerId, msgId = null) {
  if(peerId === null || peerId === undefined || peerId === '') return;
  try {
    await multimodalController.openAutomationChat(peerId, msgId);
  } catch(err) {
    multimodalController.showToast(err?.message || 'Could not open Telegram chat', 'warn');
  }
}

function openLink(url) {
  if(typeof url !== 'string' || !url.trim()) return;
  const trimmed = url.trim();
  try {
    const host = new URL(trimmed).hostname.toLowerCase();
    if(host === 'x.com' || host.endsWith('.x.com') || host === 'twitter.com' || host.endsWith('.twitter.com')) {
      void multimodalController.switchMode('x').then(() => multimodalController.navigate('x', trimmed));
      return;
    }
    if(host === 'reddit.com' || host.endsWith('.reddit.com') || host === 'redd.it') {
      void multimodalController.switchMode('reddit').then(() => multimodalController.navigate('reddit', trimmed));
      return;
    }
  } catch(err) {}
  const helpers = getSafeElectronHelpers();
  if(helpers && typeof helpers.openExternal === 'function') {
    helpers.openExternal(trimmed);
    return;
  }
  if(typeof window !== 'undefined' && typeof window.open === 'function') {
    window.open(trimmed, '_blank', 'noopener,noreferrer');
  }
}

function cancelPendingJob(job) {
  if(!job?.id) return;
  void multimodalController.cancelAutomationPendingJob(job.id);
}

function retryRun(run) {
  if(!run?.ruleId) return;
  const sampleEvent = run.url
    ? {
      url: run.url,
      itemKey: run.url,
      text: run.summary || '',
      source: run.source || ''
    }
    : undefined;
  void multimodalController.testAutomationRule(run.ruleId, sampleEvent);
}

function deleteRun(run) {
  if(!run?.id) return;
  void multimodalController.deleteAutomationRun(run.id);
}

function pruneOldRuns() {
  void multimodalController.pruneAutomationRuns({keepCount: 5});
}

function formatTimestamp(ts) {
  if(typeof props.formatTime === 'function') {
    return props.formatTime(ts);
  }
  return ts ? new Date(ts).toLocaleTimeString() : '';
}

function triggerLabel(type) {
  return TRIGGER_LABEL_MAP[type] || type || 'Trigger';
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status || 'Done';
}

function statusTone(status) {
  return STATUS_TONES[status] || 'neutral';
}

function serializeTargets(list) {
  const targetPeers = Array.isArray(list)
    ? list.map((p) => ({peerId: p.peerId, title: p.title || ''}))
    : [];
  return {
    targetPeerIds: targetPeers.map((p) => p.peerId),
    targetPeers
  };
}

function defaultTemplateForQuickTrigger(triggerId, actionId) {
  if(actionId === 'telegram.waitReplyAndForward' || triggerId === 'clipboard.url') {
    return '{{url}}';
  }
  if(triggerId === 'reddit.save') {
    return '{{title}}\n{{url}}';
  }
  return '{{text}}\n{{url}}';
}

function buildQuickRulePayload() {
  const triggerId = quickTrigger.value;
  const actionId = quickAction.value;
  const triggerText = triggerLabel(triggerId);
  const actionText = ACTION_LABEL_MAP[actionId] || 'Telegram';
  const isX = triggerId === 'x.like' || triggerId === 'x.bookmark';

  let action;
  if(actionId === 'telegram.waitReplyAndForward') {
    const targets = serializeTargets(quickTargetPeers.value);
    action = {
      type: 'telegram.waitReplyAndForward',
      botPeerId: quickBotPeer.value?.peerId ?? null,
      botPeerTitle: quickBotPeer.value?.title || '',
      template: defaultTemplateForQuickTrigger(triggerId, actionId),
      targetPeerIds: targets.targetPeerIds,
      targetPeers: targets.targetPeers,
      mediaOnly: Boolean(quickMediaOnly.value),
      dropAuthor: Boolean(quickDropAuthor.value),
      timeoutMs: 300000
    };
  } else if(actionId === 'telegram.forward') {
    const targets = serializeTargets(quickTargetPeers.value);
    action = {
      type: 'telegram.forward',
      targetPeerIds: targets.targetPeerIds,
      targetPeers: targets.targetPeers,
      dropAuthor: Boolean(quickDropAuthor.value)
    };
  } else {
    action = {
      type: 'telegram.send',
      peerId: quickSendPeer.value?.peerId ?? null,
      peerTitle: quickSendPeer.value?.title || '',
      template: defaultTemplateForQuickTrigger(triggerId, actionId)
    };
  }

  return normalizeAutomationRule({
    name: `${triggerText} → ${actionText}`,
    description: '',
    enabled: true,
    trigger: {
      type: triggerId,
      sourcePeerId: triggerId === 'telegram.incoming' ? (quickSourcePeer.value?.peerId ?? null) : null,
      sourcePeerTitle: triggerId === 'telegram.incoming' ? (quickSourcePeer.value?.title || '') : '',
      mediaFilter: triggerId === 'telegram.incoming' && quickMediaOnly.value ? 'media' : 'any',
      scanLikesPage: false
    },
    filters: {
      onlyWithLinks: triggerId === 'clipboard.url',
      onlyWithMedia: false,
      domains: isX ? ['x.com', 'twitter.com'] : [],
      keywordIncludes: [],
      keywordExcludes: [],
      dedupe: Boolean(quickDedupe.value)
    },
    actions: [action]
  });
}

function resetQuickBuilder() {
  quickSourcePeer.value = null;
  quickBotPeer.value = null;
  quickSendPeer.value = null;
  quickTargetPeers.value = [];
  quickErrors.value = [];
}

function selectQuickTrigger(id) {
  quickTrigger.value = id;
  quickErrors.value = [];
}

function selectQuickAction(id) {
  quickAction.value = id;
  quickErrors.value = [];
}

async function saveQuickRule() {
  const payload = buildQuickRulePayload();
  const check = validateAutomationRule(payload);
  quickErrors.value = check.errors;
  if(!check.valid) return;

  savingRule.value = true;
  try {
    await multimodalController.saveAutomationRule(payload);
    resetQuickBuilder();
    builderExpanded.value = false;
  } catch(err) {
    multimodalController.showToast(err?.message || 'Failed to save automation', 'warn');
  } finally {
    savingRule.value = false;
  }
}

function openAdvancedFromQuick() {
  editingRule.value = buildQuickRulePayload();
}

function formatActionSummary(rule) {
  const actions = Array.isArray(rule?.actions) ? rule.actions : [];
  if(actions.length === 0) return 'No actions configured';
  return actions.map((action) => {
    if(action.type === 'telegram.waitReplyAndForward') {
      const targetChat = action.botPeerTitle || (action.botPeerId != null ? `Chat ${action.botPeerId}` : 'Chat');
      const count = Array.isArray(action.targetPeerIds) ? action.targetPeerIds.length : 0;
      const targetText = count === 1
        ? (action.targetPeers?.[0]?.title || '1 chat')
        : `${count} ${count === 1 ? 'channel' : 'channels'}`;
      return `${targetChat} → ${targetText}`;
    }
    if(action.type === 'telegram.send') {
      const dest = action.peerTitle || (action.peerId != null ? `Chat ${action.peerId}` : 'Telegram chat');
      return `Send → ${dest}`;
    }
    if(action.type === 'telegram.forward') {
      const count = Array.isArray(action.targetPeerIds) ? action.targetPeerIds.length : 0;
      const targetText = count === 1
        ? (action.targetPeers?.[0]?.title || '1 chat')
        : `${count} channels`;
      return `Forward → ${targetText}`;
    }
    if(action.type === 'bridge.share') {
      return `Bridge → ${getModeMeta(action.target || 'telegram').label}`;
    }
    if(action.type === 'clipboard.copy') {
      return 'Copy to Clipboard';
    }
    if(action.type === 'notify') {
      return 'Desktop Notification';
    }
    return action.type;
  }).join(' · ');
}

function formatPendingTargets(job) {
  const count = Array.isArray(job?.targetPeerIds) ? job.targetPeerIds.length : 0;
  if(count === 0) return '';
  if(count === 1) {
    return job.targetPeers?.[0]?.title || '1 destination';
  }
  return `${count} destinations`;
}

function toggleMaster() {
  void multimodalController.setAutomationMasterEnabled(!masterEnabled.value);
}

function onNewRuleClick() {
  if(rules.value.length > 0) {
    builderExpanded.value = !builderExpanded.value;
    quickErrors.value = [];
  } else {
    openAdvancedFromQuick();
  }
}

function openEditRule(rule) {
  editingRule.value = {
    ...rule,
    trigger: rule.trigger ? {...rule.trigger} : undefined,
    filters: rule.filters ? {
      ...rule.filters,
      domains: [...(rule.filters.domains || [])],
      keywordIncludes: [...(rule.filters.keywordIncludes || [])],
      keywordExcludes: [...(rule.filters.keywordExcludes || [])]
    } : undefined,
    actions: Array.isArray(rule.actions) ? rule.actions.map((a) => ({
      ...a,
      ...(Array.isArray(a.targetPeerIds) ? {targetPeerIds: [...a.targetPeerIds]} : {}),
      ...(Array.isArray(a.targetPeers) ? {targetPeers: a.targetPeers.map((p) => ({...p}))} : {})
    })) : []
  };
}

function cancelEdit() {
  editingRule.value = null;
}

async function handleSaveRule(rulePayload) {
  savingRule.value = true;
  try {
    await multimodalController.saveAutomationRule(rulePayload);
    editingRule.value = null;
    builderExpanded.value = false;
  } catch(err) {
    multimodalController.showToast(err?.message || 'Failed to save automation', 'warn');
  } finally {
    savingRule.value = false;
  }
}

async function handleLiveSaveRule(rulePayload) {
  try {
    await multimodalController.saveAutomationRule(rulePayload, {silent: true});
  } catch(err) {
    // Live save retries cleanly on next valid edit or explicit Save
  }
}

function toggleRuleEnabled(rule) {
  void multimodalController.toggleAutomationRule(rule.id, !rule.enabled);
}

function testRule(rule) {
  void multimodalController.testAutomationRule(rule.id);
}

function deleteRule(rule) {
  void multimodalController.deleteAutomationRule(rule.id);
}

function clearRuns() {
  void multimodalController.clearAutomationRuns();
}

function clearSeen() {
  void multimodalController.clearAutomationSeen();
}
</script>

<template lang="pug">
.ugram-auto-panel(data-testid="automation-panel")
  AutomationRuleEditor(
    v-if="editingRule"
    :rule="editingRule"
    :peers="telegramPeers"
    :saving="savingRule"
    @save="handleSaveRule"
    @live-save="handleLiveSaveRule"
    @cancel="cancelEdit"
  )

  template(v-else)
    .ugram-auto-toolbar
      DsSwitch.ugram-auto-master-btn(
        :checked="masterEnabled"
        data-automation-action="master-toggle"
        @change="toggleMaster"
      )
        span.ugram-auto-master-btn__text
          span.ugram-auto-master-btn__label {{ masterEnabled ? 'Automations ON' : 'Automations Paused' }}
          span.ugram-auto-master-btn__sub {{ activeRuleCount }} active {{ activeRuleCount === 1 ? 'rule' : 'rules' }}

      button.ugram-bridge-btn.ugram-bridge-btn--primary(
        type="button"
        data-automation-action="new-rule"
        @click="onNewRuleClick"
      )
        span {{ rules.length > 0 && builderExpanded ? 'Close' : '+ New' }}

    .ugram-auto-scroll
      section.ugram-auto-block(v-if="rules.length > 0" data-automation-section="rules")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading Active &amp; Saved Rules ({{ rules.length }})

        .ugram-auto-rules-list
          article.ugram-auto-rule-card.ds-card(
            v-for="rule in rules"
            :key="rule.id"
            :data-rule-id="rule.id"
            :class="{'is-disabled': !rule.enabled || !masterEnabled}"
          )
            .ugram-auto-rule-card__top
              .ugram-auto-rule-card__info
                h4.ugram-auto-rule-card__name {{ rule.name }}
                DsBadge(tone="accent" :text="triggerLabel(rule.trigger?.type)")
              DsSwitch(
                :checked="Boolean(rule.enabled)"
                data-rule-toggle=""
                :aria-label="`Toggle ${rule.name}`"
                @change="toggleRuleEnabled(rule)"
              )

            p.ugram-auto-rule-card__summary {{ formatActionSummary(rule) }}

            .ugram-auto-rule-card__footer
              .ugram-auto-rule-card__stats
                span {{ rule.stats?.triggered || 0 }} / {{ rule.stats?.succeeded || 0 }} ok
                span.ugram-auto-rule-card__failed(v-if="(rule.stats?.failed || 0) > 0") · {{ rule.stats.failed }} err
              .ugram-auto-rule-card__actions
                button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--subtle(
                  type="button"
                  data-rule-action="test"
                  @click="testRule(rule)"
                )
                  span Test
                button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--subtle(
                  type="button"
                  data-rule-action="edit"
                  @click="openEditRule(rule)"
                )
                  span Edit
                button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost.ugram-auto-btn-danger(
                  type="button"
                  data-rule-action="delete"
                  @click="deleteRule(rule)"
                )
                  span Delete

      section.ugram-auto-block(v-if="showBuilder" data-automation-section="builder")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading New Automation
          button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
            type="button"
            data-automation-action="advanced-editor"
            @click="openAdvancedFromQuick"
          )
            span Advanced…

        .ugram-auto-builder.ds-card
          .ds-field(data-automation-group="trigger")
            span.ds-field__label Trigger
            .ugram-auto-pill-group
              DsTogglePill(
                v-for="opt in QUICK_TRIGGER_OPTIONS"
                :key="opt.id"
                variant="subtle"
                size="sm"
                :active="quickTrigger === opt.id"
                :label="opt.label"
                :data-quick-trigger="opt.id"
                @click="selectQuickTrigger(opt.id)"
              )

          .ds-field(v-if="quickTrigger === 'telegram.incoming'")
            span.ds-field__label Source chat
            TelegramPeerPicker(
              mode="single"
              :model-value="quickSourcePeer"
              :peers="telegramPeers"
              select-label="Any chat (optional)…"
              test-id="quick-source-peer"
              @update:model-value="quickSourcePeer = $event"
            )

          .ds-field(data-automation-group="action")
            span.ds-field__label Action
            .ugram-auto-pill-group
              DsTogglePill(
                v-for="opt in QUICK_ACTION_OPTIONS"
                :key="opt.id"
                variant="subtle"
                size="sm"
                :active="quickAction === opt.id"
                :label="opt.label"
                :data-quick-action="opt.id"
                @click="selectQuickAction(opt.id)"
              )

          template(v-if="quickAction === 'telegram.waitReplyAndForward'")
            .ds-field
              span.ds-field__label Target chat
              TelegramPeerPicker(
                mode="single"
                :model-value="quickBotPeer"
                :peers="telegramPeers"
                :require-send-permission="true"
                select-label="Select chat…"
                test-id="quick-bot-peer"
                @update:model-value="quickBotPeer = $event"
              )
            .ds-field
              span.ds-field__label Forward to
              TelegramPeerPicker(
                mode="multi"
                kind-hint="channel"
                :model-value="quickTargetPeers"
                :peers="telegramPeers"
                :require-send-permission="true"
                add-label="+ Add channel / chat"
                test-id="quick-target-peers"
                @update:model-value="quickTargetPeers = $event"
              )

          template(v-else-if="quickAction === 'telegram.send'")
            .ds-field
              span.ds-field__label Destination
              TelegramPeerPicker(
                mode="single"
                :model-value="quickSendPeer"
                :peers="telegramPeers"
                :require-send-permission="true"
                select-label="Select chat…"
                test-id="quick-send-peer"
                @update:model-value="quickSendPeer = $event"
              )

          template(v-else)
            .ds-field
              span.ds-field__label Forward to
              TelegramPeerPicker(
                mode="multi"
                kind-hint="channel"
                :model-value="quickTargetPeers"
                :peers="telegramPeers"
                :require-send-permission="true"
                add-label="+ Add channel / chat"
                test-id="quick-target-peers"
                @update:model-value="quickTargetPeers = $event"
              )

          .ds-field(data-automation-group="options")
            span.ds-field__label Options
            .ugram-auto-pill-group
              DsTogglePill(
                variant="subtle"
                size="sm"
                :active="quickDedupe"
                label="Remember processed"
                data-quick-option="dedupe"
                @click="quickDedupe = !quickDedupe"
              )
              DsTogglePill(
                v-if="showMediaOnlyOption"
                variant="subtle"
                size="sm"
                :active="quickMediaOnly"
                label="Media only"
                data-quick-option="mediaOnly"
                @click="quickMediaOnly = !quickMediaOnly"
              )
              DsTogglePill(
                v-if="showDropAuthorOption"
                variant="subtle"
                size="sm"
                :active="quickDropAuthor"
                label="Hide sender"
                data-quick-option="dropAuthor"
                @click="quickDropAuthor = !quickDropAuthor"
              )

          .ugram-auto-errors(v-if="quickErrors.length > 0" role="alert" data-quick-errors="")
            p.ugram-auto-errors__item(v-for="(err, errIdx) in quickErrors" :key="errIdx") {{ err }}

          .ugram-auto-builder__footer
            button.ugram-bridge-btn.ugram-bridge-btn--primary(
              type="button"
              data-automation-action="quick-save"
              :disabled="savingRule"
              @click="saveQuickRule"
            )
              span {{ savingRule ? 'Saving…' : 'Add Automation' }}

      section.ugram-auto-block(v-if="pendingJobs.length > 0" data-automation-section="pending")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading Waiting for Reply ({{ pendingJobs.length }})
        .ugram-auto-pending-list
          .ugram-auto-pending-card.is-clickable(
            v-for="job in pendingJobs"
            :key="job.id"
            role="button"
            tabindex="0"
            :aria-expanded="isCardExpanded(`pending:${job.id}`) ? 'true' : 'false'"
            :class="{'is-expanded': isCardExpanded(`pending:${job.id}`)}"
            :data-pending-job-id="job.id"
            @click="toggleCardExpanded(`pending:${job.id}`)"
            @keydown="onCardKeydown($event, `pending:${job.id}`)"
          )
            .ugram-auto-pending-card__head
              span.ugram-auto-pulse-dot(aria-hidden="true")
              span.ugram-auto-pending-card__title Waiting for reply from {{ job.botPeerTitle || `Chat ${job.botPeerId}` }}…
              span.ugram-auto-time {{ formatTimestamp(job.lastStatusAt || job.createdAt) }}
              span.ugram-auto-chevron(
                aria-hidden="true"
                :class="{'is-open': isCardExpanded(`pending:${job.id}`)}"
              ) ▾
            .ugram-auto-live-status(v-if="job.lastStatusText" data-live-status="")
              span.ugram-auto-live-status__dot(aria-hidden="true")
              span.ugram-auto-live-status__text {{ job.lastStatusText }}
              span.ugram-auto-live-status__tag live
            .ugram-auto-pending-card__meta
              span(v-if="formatPendingTargets(job)") → {{ formatPendingTargets(job) }}
              span.ugram-auto-pending-card__url(v-if="job.sourceEvent?.url || job.sentText") {{ job.sourceEvent?.url || job.sentText }}

            .ugram-auto-detail(
              v-if="isCardExpanded(`pending:${job.id}`)"
              data-live-detail="pending"
              @click.stop
            )
              .ugram-auto-timeline
                .ugram-auto-timeline__item(
                  v-for="(step, stepIdx) in getPendingTimeline(job)"
                  :key="stepIdx"
                )
                  span.ugram-auto-timeline__dot(
                    aria-hidden="true"
                    :class="`is-${step.status}`"
                  ) {{ timelineGlyph(step.status) }}
                  .ugram-auto-timeline__body
                    span.ugram-auto-timeline__text {{ step.text }}
                    span.ugram-auto-live-status__tag(v-if="step.status === 'live'") live
                  span.ugram-auto-time(v-if="step.at") {{ formatTimestamp(step.at) }}

              .ugram-auto-deliveries(v-if="getJobDeliveries(job).length > 0")
                span.ugram-auto-detail__label Destinations
                .ugram-auto-deliveries__list
                  DsTogglePill.ugram-auto-delivery-pill(
                    v-for="dest in getJobDeliveries(job)"
                    :key="dest.peerId"
                    variant="subtle"
                    size="sm"
                    :class="`is-${dest.status}`"
                    :label="`${deliveryGlyph(dest.status)} ${dest.title || `Chat ${dest.peerId}`}`"
                    :data-delivery-peer="dest.peerId"
                    :data-delivery-status="dest.status"
                    @click="openChat(dest.peerId)"
                  )

              .ugram-auto-detail__actions
                DsTogglePill(
                  variant="subtle"
                  size="sm"
                  label="Open Chat"
                  data-detail-action="open-chat"
                  @click="openChat(job.botPeerId, job.sentMid)"
                )
                DsTogglePill(
                  v-if="job.sourceEvent?.url"
                  variant="subtle"
                  size="sm"
                  label="Open Link"
                  data-detail-action="open-link"
                  @click="openLink(job.sourceEvent.url)"
                )
                DsTogglePill.ugram-auto-pill-danger(
                  variant="subtle"
                  size="sm"
                  label="Cancel Wait"
                  data-detail-action="cancel-job"
                  @click="cancelPendingJob(job)"
                )

      section.ugram-auto-block(data-automation-section="runs")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading Recent Activity
          .ugram-auto-block__actions
            button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
              v-if="hasPrunableRuns"
              type="button"
              data-automation-action="prune-runs"
              title="Keep only active and the 5 most recent activity entries"
              @click="pruneOldRuns"
            )
              span Drop Old
            button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
              type="button"
              data-automation-action="clear-seen"
              :disabled="seenCount === 0"
              title="Reset deduplication memory so previously processed items can run again"
              @click="clearSeen"
            )
              span Reset Memory{{ seenCount > 0 ? ` (${seenCount})` : '' }}
            button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
              type="button"
              data-automation-action="clear-runs"
              :disabled="runs.length === 0"
              @click="clearRuns"
            )
              span Clear

        p.ugram-bridge-feed__empty(v-if="runs.length === 0") No automation activity yet.
        .ugram-auto-runs-list(v-else)
          article.ugram-auto-run-item.ugram-auto-run-card.ds-card.is-clickable(
            v-for="run in runs"
            :key="run.id"
            role="button"
            tabindex="0"
            :aria-expanded="isCardExpanded(`run:${run.id}`) ? 'true' : 'false'"
            :class="{'is-expanded': isCardExpanded(`run:${run.id}`)}"
            :data-run-id="run.id"
            @click="toggleCardExpanded(`run:${run.id}`)"
            @keydown="onCardKeydown($event, `run:${run.id}`)"
          )
            .ugram-auto-run-item__top
              DsBadge(:tone="statusTone(run.status)" :text="statusLabel(run.status)")
              span.ugram-auto-run-item__name {{ run.ruleName || 'Automation' }}
              DsBadge(v-if="run.isTest" tone="neutral" text="Test")
              span.ugram-auto-time {{ formatTimestamp(run.finishedAt || run.startedAt) }}
              span.ugram-auto-chevron(
                aria-hidden="true"
                :class="{'is-open': isCardExpanded(`run:${run.id}`)}"
              ) ▾
              button.ugram-auto-run-dismiss(
                type="button"
                aria-label="Dismiss activity"
                title="Dismiss activity"
                data-run-action="delete"
                @click.stop="deleteRun(run)"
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
              v-if="isCardExpanded(`run:${run.id}`)"
              data-live-detail="run"
              @click.stop
            )
              .ugram-auto-timeline(v-if="getRunTimeline(run).length > 0")
                .ugram-auto-timeline__item(
                  v-for="(step, stepIdx) in getRunTimeline(run)"
                  :key="stepIdx"
                )
                  span.ugram-auto-timeline__dot(
                    aria-hidden="true"
                    :class="`is-${step.status}`"
                  ) {{ timelineGlyph(step.status) }}
                  .ugram-auto-timeline__body
                    span.ugram-auto-timeline__text {{ step.text }}
                    span.ugram-auto-live-status__tag(v-if="step.status === 'live'") live
                  span.ugram-auto-time(v-if="step.at") {{ formatTimestamp(step.at) }}

              .ugram-auto-deliveries(v-if="getRunDeliveries(run).length > 0")
                span.ugram-auto-detail__label Deliveries
                .ugram-auto-deliveries__list
                  DsTogglePill.ugram-auto-delivery-pill(
                    v-for="dest in getRunDeliveries(run)"
                    :key="dest.peerId"
                    variant="subtle"
                    size="sm"
                    :class="`is-${dest.status}`"
                    :label="`${deliveryGlyph(dest.status)} ${dest.title || `Chat ${dest.peerId}`}`"
                    :data-delivery-peer="dest.peerId"
                    :data-delivery-status="dest.status"
                    @click="openChat(dest.peerId)"
                  )
                .ugram-auto-delivery-errors(v-if="getRunFailedDeliveries(run).length > 0")
                  p.ugram-auto-delivery-error(
                    v-for="dest in getRunFailedDeliveries(run)"
                    :key="dest.peerId"
                  ) {{ dest.title || `Chat ${dest.peerId}` }}: {{ dest.error }}

              .ugram-auto-detail__actions
                DsTogglePill(
                  v-if="getRunChatTarget(run)"
                  variant="subtle"
                  size="sm"
                  label="Open Chat"
                  data-detail-action="open-chat"
                  @click="openChat(getRunChatTarget(run).peerId, getRunChatTarget(run).msgId)"
                )
                DsTogglePill(
                  v-if="run.url"
                  variant="subtle"
                  size="sm"
                  label="Open Link"
                  data-detail-action="open-link"
                  @click="openLink(run.url)"
                )
                DsTogglePill.ugram-auto-pill-danger(
                  v-if="findLinkedPendingJob(run)"
                  variant="subtle"
                  size="sm"
                  label="Cancel Wait"
                  data-detail-action="cancel-job"
                  @click="cancelPendingJob(findLinkedPendingJob(run))"
                )
                DsTogglePill(
                  v-if="canRetryRun(run)"
                  variant="subtle"
                  size="sm"
                  label="Retry"
                  data-detail-action="retry-run"
                  @click="retryRun(run)"
                )
</template>
