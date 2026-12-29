<script setup vapor>
import {computed, ref} from 'vue';
import {
  AUTOMATION_TRIGGER_TYPES,
  createEmptyAutomationState,
  normalizeAutomationRule,
  validateAutomationRule
} from '@/ugram/multimodal/automationTemplates';
import {getModeMeta} from '@/ugram/multimodal/constants';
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
  waiting_reply: 'Waiting reply',
  running: 'Running',
  skipped: 'Skipped',
  failed: 'Failed'
};

const STATUS_TONES = {
  succeeded: 'success',
  waiting_reply: 'warn',
  running: 'warn',
  failed: 'danger',
  skipped: 'neutral'
};

const editingRule = ref(null);
const builderExpanded = ref(false);
const savingRule = ref(false);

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
const runs = computed(() => (Array.isArray(automationState.value.runs) ? automationState.value.runs : []));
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
          .ugram-auto-pending-card(
            v-for="job in pendingJobs"
            :key="job.id"
            :data-pending-job-id="job.id"
          )
            .ugram-auto-pending-card__head
              span.ugram-auto-pulse-dot(aria-hidden="true")
              span.ugram-auto-pending-card__title Waiting for reply from {{ job.botPeerTitle || `Chat ${job.botPeerId}` }}…
              span.ugram-auto-time {{ formatTimestamp(job.createdAt) }}
            .ugram-auto-pending-card__meta
              span(v-if="formatPendingTargets(job)") → {{ formatPendingTargets(job) }}
              span.ugram-auto-pending-card__url(v-if="job.sourceEvent?.url || job.sentText") {{ job.sourceEvent?.url || job.sentText }}

      section.ugram-auto-block(data-automation-section="runs")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading Recent Activity
          .ugram-auto-block__actions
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
          article.ugram-auto-run-item.ds-card(
            v-for="run in runs"
            :key="run.id"
            :data-run-id="run.id"
          )
            .ugram-auto-run-item__top
              DsBadge(:tone="statusTone(run.status)" :text="statusLabel(run.status)")
              span.ugram-auto-run-item__name {{ run.ruleName || 'Automation' }}
              DsBadge(v-if="run.isTest" tone="neutral" text="Test")
              span.ugram-auto-time {{ formatTimestamp(run.startedAt || run.finishedAt) }}
            p.ugram-auto-run-item__summary(v-if="run.url || run.summary") {{ run.url || run.summary }}
            p.ugram-auto-run-item__error(v-if="run.error") {{ run.error }}
</template>
