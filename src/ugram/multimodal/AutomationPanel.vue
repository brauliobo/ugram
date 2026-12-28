<script setup vapor>
import {computed, ref} from 'vue';
import {
  AUTOMATION_STARTER_TEMPLATES,
  AUTOMATION_TRIGGER_TYPES,
  createBlankAutomationRule,
  createEmptyAutomationState,
  createRuleFromTemplate
} from '@/ugram/multimodal/automationTemplates';
import {getModeMeta} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';
import AutomationRuleEditor from '@/ugram/multimodal/AutomationRuleEditor.vue';

const props = defineProps({
  snap: {type: Object, required: true},
  formatTime: {type: Function, default: null}
});

function formatTimestamp(ts) {
  if(typeof props.formatTime === 'function') {
    return props.formatTime(ts);
  }
  return ts ? new Date(ts).toLocaleTimeString() : '';
}

const TRIGGER_LABEL_MAP = AUTOMATION_TRIGGER_TYPES.reduce((acc, item) => {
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

const editingRule = ref(null);
const templatesExpanded = ref(false);
const savingRule = ref(false);

const automationState = computed(() => props.snap.automationState || createEmptyAutomationState());
const masterEnabled = computed(() => automationState.value.masterEnabled !== false);
const rules = computed(() => (Array.isArray(automationState.value.rules) ? automationState.value.rules : []));
const pendingJobs = computed(() => (Array.isArray(automationState.value.pendingJobs) ? automationState.value.pendingJobs : []));
const runs = computed(() => (Array.isArray(automationState.value.runs) ? automationState.value.runs : []));
const seenCount = computed(() => Number(automationState.value.seenCount) || 0);
const activeRuleCount = computed(() => rules.value.filter((r) => r.enabled).length);
const telegramPeers = computed(() => (Array.isArray(props.snap.telegramPeers) ? props.snap.telegramPeers : []));
const showTemplates = computed(() => rules.value.length === 0 || templatesExpanded.value);

function triggerLabel(type) {
  return TRIGGER_LABEL_MAP[type] || type || 'Trigger';
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status || 'Done';
}

function formatActionSummary(rule) {
  const actions = Array.isArray(rule?.actions) ? rule.actions : [];
  if(actions.length === 0) return 'No actions configured';
  return actions.map((action) => {
    if(action.type === 'telegram.waitReplyAndForward') {
      const botName = action.botPeerTitle || (action.botPeerId != null ? `Bot ${action.botPeerId}` : 'Bot');
      const count = Array.isArray(action.targetPeerIds) ? action.targetPeerIds.length : 0;
      const targetText = count === 1
        ? (action.targetPeers?.[0]?.title || '1 chat')
        : `${count} ${count === 1 ? 'channel' : 'channels'}`;
      return `${botName} → ${targetText}`;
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

function openNewRule() {
  editingRule.value = createBlankAutomationRule();
}

function openFromTemplate(templateId) {
  editingRule.value = createRuleFromTemplate(templateId);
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
    templatesExpanded.value = false;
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

function toggleTemplates() {
  templatesExpanded.value = !templatesExpanded.value;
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
      button.ugram-auto-master-btn(
        type="button"
        role="switch"
        data-automation-action="master-toggle"
        :aria-checked="masterEnabled ? 'true' : 'false'"
        :class="{'is-on': masterEnabled}"
        @click="toggleMaster"
      )
        span.ugram-auto-switch-track(aria-hidden="true")
          span.ugram-auto-switch-thumb
        span.ugram-auto-master-btn__text
          span.ugram-auto-master-btn__label {{ masterEnabled ? 'Automations ON' : 'Automations Paused' }}
          span.ugram-auto-master-btn__sub {{ activeRuleCount }} active {{ activeRuleCount === 1 ? 'rule' : 'rules' }}

      button.ugram-bridge-btn.ugram-bridge-btn--primary(
        type="button"
        data-automation-action="new-rule"
        @click="openNewRule"
      )
        span + New

    .ugram-auto-scroll
      section.ugram-auto-block(v-if="rules.length > 0" data-automation-section="rules")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading Active &amp; Saved Rules ({{ rules.length }})
          button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--subtle(
            type="button"
            data-automation-action="toggle-templates"
            @click="toggleTemplates"
          )
            span {{ templatesExpanded ? 'Hide Templates' : '+ From Template' }}

        .ugram-auto-rules-list
          article.ugram-auto-rule-card(
            v-for="rule in rules"
            :key="rule.id"
            :data-rule-id="rule.id"
            :class="{'is-disabled': !rule.enabled || !masterEnabled}"
          )
            .ugram-auto-rule-card__top
              .ugram-auto-rule-card__info
                h4.ugram-auto-rule-card__name {{ rule.name }}
                span.ugram-auto-trigger-pill {{ triggerLabel(rule.trigger?.type) }}
              button.ugram-auto-switch(
                type="button"
                role="switch"
                data-rule-toggle=""
                :aria-checked="rule.enabled ? 'true' : 'false'"
                :aria-label="`Toggle ${rule.name}`"
                :class="{'is-on': rule.enabled}"
                @click="toggleRuleEnabled(rule)"
              )
                span.ugram-auto-switch-track(aria-hidden="true")
                  span.ugram-auto-switch-thumb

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

      section.ugram-auto-block(v-if="showTemplates" data-automation-section="templates")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading 1-Click Starter Templates
        p.ugram-auto-intro(v-if="rules.length === 0") Pick a template below, choose your Telegram bot or channels, and save.
        .ugram-auto-templates
          button.ugram-auto-tpl-card(
            v-for="(tpl, tplIdx) in AUTOMATION_STARTER_TEMPLATES"
            :key="tpl.id"
            type="button"
            :class="{'is-featured': tplIdx === 0}"
            :data-template-id="tpl.id"
            @click="openFromTemplate(tpl.id)"
          )
            .ugram-auto-tpl-card__top
              span.ugram-auto-tpl-card__name {{ tpl.name }}
              span.ugram-auto-tpl-card__badge(v-if="tpl.badge") {{ tpl.badge }}
            p.ugram-auto-tpl-card__desc {{ tpl.description }}

      section.ugram-auto-block(v-if="pendingJobs.length > 0" data-automation-section="pending")
        .ugram-auto-block__header
          h3.ugram-bridge-feed-section__heading Waiting for Bot Reply ({{ pendingJobs.length }})
        .ugram-auto-pending-list
          .ugram-auto-pending-card(
            v-for="job in pendingJobs"
            :key="job.id"
            :data-pending-job-id="job.id"
          )
            .ugram-auto-pending-card__head
              span.ugram-auto-pulse-dot(aria-hidden="true")
              span.ugram-auto-pending-card__title Waiting for reply from {{ job.botPeerTitle || `Bot ${job.botPeerId}` }}…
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
          article.ugram-auto-run-item(
            v-for="run in runs"
            :key="run.id"
            :data-run-id="run.id"
          )
            .ugram-auto-run-item__top
              span.ugram-auto-status-pill(:class="`ugram-auto-status-pill--${run.status || 'succeeded'}`") {{ statusLabel(run.status) }}
              span.ugram-auto-run-item__name {{ run.ruleName || 'Automation' }}
              span.ugram-auto-test-tag(v-if="run.isTest") Test
              span.ugram-auto-time {{ formatTimestamp(run.startedAt || run.finishedAt) }}
            p.ugram-auto-run-item__summary(v-if="run.url || run.summary") {{ run.url || run.summary }}
            p.ugram-auto-run-item__error(v-if="run.error") {{ run.error }}
</template>
