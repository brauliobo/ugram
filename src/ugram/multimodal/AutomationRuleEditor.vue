<script setup>
import {computed, onBeforeUnmount, ref, watch} from 'vue';
import {
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_MEDIA_FILTERS,
  AUTOMATION_TEMPLATE_VARIABLES,
  AUTOMATION_TRIGGER_TYPES,
  normalizeAutomationRule,
  validateAutomationRule
} from '@/ugram/multimodal/automationTemplates';
import {MULTIMODAL_MODES} from '@/ugram/multimodal/constants';
import TelegramPeerPicker from '@/ugram/multimodal/TelegramPeerPicker.vue';
import DsBadge from '@/vue/common/DsBadge.vue';
import DsSwitch from '@/vue/common/DsSwitch.vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';

const props = defineProps({
  rule: {type: Object, required: true},
  peers: {type: Array, default: () => []},
  saving: {type: Boolean, default: false}
});

const emit = defineEmits(['save', 'live-save', 'cancel']);

const ruleId = ref(null);
const templateId = ref(null);
const name = ref('');
const description = ref('');
const enabled = ref(true);

// Trigger state
const triggerType = ref('x.like');
const triggerSourcePeer = ref(null);
const triggerMediaFilter = ref('any');
const triggerScanLikesPage = ref(false);
const triggerSourceAuthor = ref('');

// Filters state
const filtersOpen = ref(false);
const filterDedupe = ref(true);
const filterOnlyWithMedia = ref(false);
const filterOnlyWithLinks = ref(false);
const filterDomainsText = ref('');
const filterKeywordIncludesText = ref('');
const filterKeywordExcludesText = ref('');

// Action steps state
const actions = ref([]);

// Validation & live-save state
const validationErrors = ref([]);
const submittedOnce = ref(false);
const liveStatus = ref(''); // '' | 'pending' | 'saved'
let isHydrating = false;
let liveSaveTimer = null;
let lastLiveSavedJson = '';
let nextActionStepKey = 1;

function createStepKey() {
  return `step_${nextActionStepKey++}`;
}

function createDefaultActionForType(type, key = createStepKey()) {
  if(type === 'telegram.waitReplyAndForward') {
    return {
      _key: key,
      type: 'telegram.waitReplyAndForward',
      botPeer: null,
      template: '{{url}}',
      targetPeers: [],
      mediaOnly: true,
      dropAuthor: false,
      timeoutMs: 300000
    };
  }
  if(type === 'telegram.forward') {
    return {
      _key: key,
      type: 'telegram.forward',
      targetPeers: [],
      dropAuthor: false
    };
  }
  if(type === 'bridge.share') {
    return {
      _key: key,
      type: 'bridge.share',
      target: 'telegram',
      template: '{{text}}\n{{url}}',
      switchTab: false
    };
  }
  if(type === 'clipboard.copy') {
    return {
      _key: key,
      type: 'clipboard.copy',
      template: '{{url}}'
    };
  }
  if(type === 'notify') {
    return {
      _key: key,
      type: 'notify',
      template: 'Automation triggered from {{source}}'
    };
  }
  return {
    _key: key,
    type: 'telegram.send',
    peer: null,
    template: '{{url}}'
  };
}

function toTargetPeerChips(raw) {
  if(Array.isArray(raw?.targetPeers) && raw.targetPeers.length) {
    return raw.targetPeers.map((p) => ({
      peerId: p.peerId ?? p.id,
      title: p.title || `Chat ${p.peerId ?? p.id}`,
      kind: p.kind || '',
      username: p.username || ''
    }));
  }
  if(Array.isArray(raw?.targetPeerIds)) {
    return raw.targetPeerIds.map((id) => ({peerId: id, title: `Chat ${id}`, kind: '', username: ''}));
  }
  return [];
}

function serializeTargetPeers(list) {
  const targetPeers = Array.isArray(list)
    ? list.map((p) => ({peerId: p.peerId, title: p.title || ''}))
    : [];
  return {
    targetPeerIds: targetPeers.map((p) => p.peerId),
    targetPeers
  };
}

function toEditorAction(raw) {
  const _key = createStepKey();
  const type = raw?.type || 'telegram.send';
  if(type === 'telegram.waitReplyAndForward') {
    return {
      _key,
      type,
      botPeer: raw.botPeerId !== null && raw.botPeerId !== undefined && raw.botPeerId !== ''
        ? {peerId: raw.botPeerId, title: raw.botPeerTitle || `Chat ${raw.botPeerId}`, kind: '', username: ''}
        : null,
      template: typeof raw.template === 'string' ? raw.template : '{{url}}',
      targetPeers: toTargetPeerChips(raw),
      mediaOnly: raw.mediaOnly !== false,
      dropAuthor: Boolean(raw.dropAuthor),
      timeoutMs: Number(raw.timeoutMs) || 300000
    };
  }
  if(type === 'telegram.send') {
    return {
      _key,
      type,
      peer: raw.peerId !== null && raw.peerId !== undefined && raw.peerId !== ''
        ? {peerId: raw.peerId, title: raw.peerTitle || `Chat ${raw.peerId}`, kind: '', username: ''}
        : null,
      template: typeof raw.template === 'string' ? raw.template : '{{url}}'
    };
  }
  if(type === 'telegram.forward') {
    return {
      _key,
      type,
      targetPeers: toTargetPeerChips(raw),
      dropAuthor: Boolean(raw.dropAuthor)
    };
  }
  if(type === 'bridge.share') {
    return {
      _key,
      type,
      target: raw.target || 'telegram',
      template: typeof raw.template === 'string' ? raw.template : '{{text}}\n{{url}}',
      switchTab: Boolean(raw.switchTab)
    };
  }
  if(type === 'clipboard.copy') {
    return {
      _key,
      type,
      template: typeof raw.template === 'string' ? raw.template : '{{url}}'
    };
  }
  return {
    _key,
    type: 'notify',
    template: typeof raw.template === 'string' ? raw.template : 'Automation triggered from {{source}}'
  };
}

function clearLiveSaveTimer() {
  if(liveSaveTimer) {
    clearTimeout(liveSaveTimer);
    liveSaveTimer = null;
  }
}

function hydrateFromRule(input) {
  isHydrating = true;
  clearLiveSaveTimer();
  const norm = normalizeAutomationRule(input || {});
  ruleId.value = norm.id || null;
  templateId.value = norm.templateId || null;
  name.value = norm.name || '';
  description.value = norm.description || '';
  enabled.value = norm.enabled !== false;

  triggerType.value = norm.trigger.type || 'x.like';
  triggerSourcePeer.value = norm.trigger.sourcePeerId !== null && norm.trigger.sourcePeerId !== undefined && norm.trigger.sourcePeerId !== ''
    ? {peerId: norm.trigger.sourcePeerId, title: norm.trigger.sourcePeerTitle || `Chat ${norm.trigger.sourcePeerId}`, kind: '', username: ''}
    : null;
  triggerMediaFilter.value = norm.trigger.mediaFilter || 'any';
  triggerScanLikesPage.value = Boolean(norm.trigger.scanLikesPage);
  triggerSourceAuthor.value = norm.trigger.sourceAuthor || '';

  filterDedupe.value = norm.filters.dedupe !== false;
  filterOnlyWithMedia.value = Boolean(norm.filters.onlyWithMedia);
  filterOnlyWithLinks.value = Boolean(norm.filters.onlyWithLinks);
  filterDomainsText.value = (norm.filters.domains || []).join(', ');
  filterKeywordIncludesText.value = (norm.filters.keywordIncludes || []).join(', ');
  filterKeywordExcludesText.value = (norm.filters.keywordExcludes || []).join(', ');

  actions.value = (norm.actions || []).map(toEditorAction);
  if(actions.value.length === 0) {
    actions.value = [createDefaultActionForType('telegram.send')];
  }
  validationErrors.value = [];
  submittedOnce.value = false;
  liveStatus.value = '';
  lastLiveSavedJson = JSON.stringify(buildRulePayload());
  isHydrating = false;
}

watch(() => props.rule, (nextRule) => {
  hydrateFromRule(nextRule);
}, {immediate: true});

onBeforeUnmount(() => {
  clearLiveSaveTimer();
});

const liveBadgeText = computed(() => {
  if(liveStatus.value === 'pending') return 'Syncing…';
  if(liveStatus.value === 'saved') return enabled.value ? 'Saved live' : 'Saved';
  return '';
});

const liveBadgeTone = computed(() => {
  if(liveStatus.value === 'pending') return 'warn';
  if(liveStatus.value === 'saved') return enabled.value ? 'success' : 'neutral';
  return 'neutral';
});

const draftSignature = computed(() => JSON.stringify(buildRulePayload()));

watch(draftSignature, (nextJson) => {
  if(isHydrating || nextJson === lastLiveSavedJson) {
    return;
  }
  clearLiveSaveTimer();
  const draft = buildRulePayload();
  const check = validateAutomationRule(draft);
  if(!check.valid) {
    liveStatus.value = '';
    return;
  }
  liveStatus.value = 'pending';
  liveSaveTimer = setTimeout(() => {
    liveSaveTimer = null;
    if(!ruleId.value) {
      ruleId.value = `rule_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
    const payload = buildRulePayload();
    const recheck = validateAutomationRule(payload);
    if(!recheck.valid) {
      liveStatus.value = '';
      return;
    }
    lastLiveSavedJson = JSON.stringify(payload);
    liveStatus.value = 'saved';
    emit('live-save', payload);
  }, 350);
});

const isEditingExisting = computed(() => Boolean(ruleId.value));
const activeTriggerMeta = computed(() => (
  AUTOMATION_TRIGGER_TYPES.find((t) => t.id === triggerType.value) || AUTOMATION_TRIGGER_TYPES[0]
));

const activeFilterCount = computed(() => {
  let count = 0;
  if(filterOnlyWithMedia.value) count++;
  if(filterOnlyWithLinks.value) count++;
  if(parseCsvList(filterDomainsText.value).length > 0) count++;
  if(parseCsvList(filterKeywordIncludesText.value).length > 0) count++;
  if(parseCsvList(filterKeywordExcludesText.value).length > 0) count++;
  if(!filterDedupe.value) count++;
  return count;
});

function parseCsvList(raw) {
  if(typeof raw !== 'string' || !raw.trim()) return [];
  return raw
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

function buildRulePayload() {
  const serializedActions = actions.value.map((step) => {
    if(step.type === 'telegram.waitReplyAndForward') {
      const targets = serializeTargetPeers(step.targetPeers);
      return {
        type: 'telegram.waitReplyAndForward',
        botPeerId: step.botPeer?.peerId ?? null,
        botPeerTitle: step.botPeer?.title || '',
        template: step.template || '{{url}}',
        targetPeerIds: targets.targetPeerIds,
        targetPeers: targets.targetPeers,
        mediaOnly: step.mediaOnly !== false,
        dropAuthor: Boolean(step.dropAuthor),
        timeoutMs: Number(step.timeoutMs) || 300000
      };
    }
    if(step.type === 'telegram.send') {
      return {
        type: 'telegram.send',
        peerId: step.peer?.peerId ?? null,
        peerTitle: step.peer?.title || '',
        template: step.template || '{{url}}'
      };
    }
    if(step.type === 'telegram.forward') {
      const targets = serializeTargetPeers(step.targetPeers);
      return {
        type: 'telegram.forward',
        targetPeerIds: targets.targetPeerIds,
        targetPeers: targets.targetPeers,
        dropAuthor: Boolean(step.dropAuthor)
      };
    }
    if(step.type === 'bridge.share') {
      return {
        type: 'bridge.share',
        target: step.target || 'telegram',
        template: step.template || '{{text}}\n{{url}}',
        switchTab: Boolean(step.switchTab)
      };
    }
    if(step.type === 'clipboard.copy') {
      return {
        type: 'clipboard.copy',
        template: step.template || '{{url}}'
      };
    }
    return {
      type: 'notify',
      template: step.template || 'Automation triggered from {{source}}'
    };
  });

  return {
    ...(ruleId.value ? {id: ruleId.value} : {}),
    ...(templateId.value ? {templateId: templateId.value} : {}),
    name: name.value.trim(),
    description: description.value.trim(),
    enabled: Boolean(enabled.value),
    trigger: {
      type: triggerType.value,
      sourcePeerId: triggerType.value === 'telegram.incoming' ? (triggerSourcePeer.value?.peerId ?? null) : null,
      sourcePeerTitle: triggerType.value === 'telegram.incoming' ? (triggerSourcePeer.value?.title || '') : '',
      sourceAuthor: triggerType.value === 'whatsapp.incoming' ? triggerSourceAuthor.value.trim() : '',
      mediaFilter: triggerType.value === 'telegram.incoming' ? triggerMediaFilter.value : 'any',
      scanLikesPage: triggerType.value === 'x.like' ? Boolean(triggerScanLikesPage.value) : false
    },
    filters: {
      onlyWithLinks: Boolean(filterOnlyWithLinks.value),
      onlyWithMedia: Boolean(filterOnlyWithMedia.value),
      domains: parseCsvList(filterDomainsText.value),
      keywordIncludes: parseCsvList(filterKeywordIncludesText.value),
      keywordExcludes: parseCsvList(filterKeywordExcludesText.value),
      dedupe: Boolean(filterDedupe.value)
    },
    actions: serializedActions
  };
}

function revalidateIfNeeded() {
  if(!submittedOnce.value) return;
  const check = validateAutomationRule(buildRulePayload());
  validationErrors.value = check.errors;
}

function onNameInput(event) {
  name.value = event.target?.value || '';
  revalidateIfNeeded();
}

function onDescriptionInput(event) {
  description.value = event.target?.value || '';
}

function onEnabledToggle(next) {
  enabled.value = Boolean(next);
}

function onTriggerTypeChange(event) {
  triggerType.value = event.target?.value || 'x.like';
  revalidateIfNeeded();
}

function onTriggerSourcePeerChange(peer) {
  triggerSourcePeer.value = peer;
}

function onMediaFilterChange(event) {
  triggerMediaFilter.value = event.target?.value || 'any';
}

function onScanLikesToggle(next) {
  triggerScanLikesPage.value = Boolean(next);
}

function onSourceAuthorInput(event) {
  triggerSourceAuthor.value = event.target?.value || '';
}

function toggleFilters() {
  filtersOpen.value = !filtersOpen.value;
}

function updateStep(idx, updater) {
  const next = actions.value.slice();
  const current = next[idx];
  if(!current) return;
  next[idx] = typeof updater === 'function' ? updater(current) : {...current, ...updater};
  actions.value = next;
  revalidateIfNeeded();
}

function onStepTypeChange(idx, event) {
  const nextType = event.target?.value || 'telegram.send';
  const next = actions.value.slice();
  const existingKey = next[idx]?._key || createStepKey();
  next[idx] = createDefaultActionForType(nextType, existingKey);
  actions.value = next;
  revalidateIfNeeded();
}

function addActionStep() {
  actions.value = [...actions.value, createDefaultActionForType('telegram.send')];
}

function removeActionStep(idx) {
  if(actions.value.length <= 1) return;
  actions.value = actions.value.filter((_, i) => i !== idx);
  revalidateIfNeeded();
}

function appendTemplateVar(idx, variable) {
  updateStep(idx, (step) => {
    const current = typeof step.template === 'string' ? step.template : '';
    const sep = current && !current.endsWith(' ') && !current.endsWith('\n') ? ' ' : '';
    return {...step, template: `${current}${sep}${variable}`};
  });
}

function actionTypeLabel(act) {
  if(act.id === 'telegram.waitReplyAndForward') {
    return 'Send → Forward Reply';
  }
  return act.label;
}

function submitRule() {
  clearLiveSaveTimer();
  submittedOnce.value = true;
  const payload = buildRulePayload();
  const result = validateAutomationRule(payload);
  validationErrors.value = result.errors;
  if(!result.valid) {
    return;
  }
  lastLiveSavedJson = JSON.stringify(payload);
  liveStatus.value = 'saved';
  emit('save', payload);
}

function cancelEdit() {
  clearLiveSaveTimer();
  emit('cancel');
}
</script>

<template lang="pug">
form.ugram-auto-editor(
  data-testid="automation-rule-editor"
  @submit.prevent="submitRule"
)
  .ugram-auto-editor__header
    .ugram-auto-editor__heading
      h3.ugram-auto-editor__title {{ isEditingExisting ? 'Edit Automation' : 'New Automation' }}
      DsSwitch(
        :checked="enabled"
        label="Enabled"
        data-rule-field="enabled"
        @change="onEnabledToggle"
      )
      DsBadge(
        v-if="liveBadgeText"
        :tone="liveBadgeTone"
        :text="liveBadgeText"
        data-rule-live-badge=""
      )
    button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
      type="button"
      data-rule-action="cancel-top"
      @click="cancelEdit"
    )
      span Back

  .ugram-auto-editor__body
    .ds-field
      label.ds-field__label Name
      input.ds-field__control(
        type="text"
        maxlength="120"
        data-rule-field="name"
        :value="name"
        placeholder="e.g. X Likes → Chat → My Channels"
        @input="onNameInput"
      )

    .ds-field
      label.ds-field__label Description (optional)
      input.ds-field__control(
        type="text"
        maxlength="400"
        data-rule-field="description"
        :value="description"
        placeholder="Short note about what this automation does"
        @input="onDescriptionInput"
      )

    section.ugram-auto-section
      h4.ugram-auto-section__title 1. When (Trigger)
      .ds-field
        select.ds-field__control(
          data-rule-field="triggerType"
          :value="triggerType"
          @change="onTriggerTypeChange"
        )
          option(
            v-for="trig in AUTOMATION_TRIGGER_TYPES"
            :key="trig.id"
            :value="trig.id"
          ) {{ trig.label }}
        p.ds-field__hint {{ activeTriggerMeta.description }}

      .ugram-auto-subfields(v-if="triggerType === 'telegram.incoming'")
        .ds-field
          label.ds-field__label Source chat (optional — blank watches all)
          TelegramPeerPicker(
            mode="single"
            :model-value="triggerSourcePeer"
            :peers="peers"
            select-label="Any Telegram chat (click to filter)…"
            test-id="trigger-source-peer"
            @update:model-value="onTriggerSourcePeerChange"
          )
        .ds-field
          label.ds-field__label Media filter
          select.ds-field__control(
            data-rule-field="mediaFilter"
            :value="triggerMediaFilter"
            @change="onMediaFilterChange"
          )
            option(
              v-for="mf in AUTOMATION_MEDIA_FILTERS"
              :key="mf.id"
              :value="mf.id"
            ) {{ mf.label }}

      .ugram-auto-subfields(v-if="triggerType === 'x.like'")
        DsSwitch.ugram-auto-switch-row(
          :checked="triggerScanLikesPage"
          label="Also scan X Likes page when opened"
          data-rule-field="scanLikesPage"
          @change="onScanLikesToggle"
        )

      .ugram-auto-subfields(v-if="triggerType === 'whatsapp.incoming'")
        .ds-field
          label.ds-field__label Filter by sender name (optional)
          input.ds-field__control(
            type="text"
            data-rule-field="sourceAuthor"
            :value="triggerSourceAuthor"
            placeholder="e.g. Family Group"
            @input="onSourceAuthorInput"
          )

    section.ugram-auto-section
      button.ugram-auto-collapsible-btn(
        type="button"
        data-rule-action="toggle-filters"
        :aria-expanded="filtersOpen ? 'true' : 'false'"
        @click="toggleFilters"
      )
        span Optional Filters
        DsBadge(v-if="activeFilterCount > 0" tone="accent" :compact="true" :text="activeFilterCount")
        span.ugram-auto-collapsible-btn__chev {{ filtersOpen ? '▾' : '▸' }}

      .ugram-auto-subfields(v-if="filtersOpen" data-rule-section="filters")
        DsSwitch.ugram-auto-switch-row(
          :checked="filterDedupe"
          label="Remember processed items (no duplicates)"
          data-rule-field="dedupe"
          @change="filterDedupe = Boolean($event)"
        )
        DsSwitch.ugram-auto-switch-row(
          :checked="filterOnlyWithMedia"
          label="Only with media"
          data-rule-field="onlyWithMedia"
          @change="filterOnlyWithMedia = Boolean($event)"
        )
        DsSwitch.ugram-auto-switch-row(
          :checked="filterOnlyWithLinks"
          label="Only with links"
          data-rule-field="onlyWithLinks"
          @change="filterOnlyWithLinks = Boolean($event)"
        )
        .ds-field
          label.ds-field__label Allowed domains (comma-separated)
          input.ds-field__control(
            type="text"
            data-rule-field="domains"
            :value="filterDomainsText"
            placeholder="e.g. x.com, twitter.com"
            @input="filterDomainsText = $event.target.value"
          )
        .ds-field
          label.ds-field__label Must include keywords
          input.ds-field__control(
            type="text"
            data-rule-field="keywordIncludes"
            :value="filterKeywordIncludesText"
            placeholder="e.g. video, release"
            @input="filterKeywordIncludesText = $event.target.value"
          )
        .ds-field
          label.ds-field__label Exclude keywords
          input.ds-field__control(
            type="text"
            data-rule-field="keywordExcludes"
            :value="filterKeywordExcludesText"
            placeholder="e.g. ad, sponsor"
            @input="filterKeywordExcludesText = $event.target.value"
          )

    section.ugram-auto-section
      .ugram-auto-section__header
        h4.ugram-auto-section__title 2. Then (Actions)
        button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--subtle(
          type="button"
          data-rule-action="add-step"
          @click="addActionStep"
        )
          span + Add Step

      .ugram-auto-step.ds-card(
        v-for="(step, idx) in actions"
        :key="step._key"
        :data-action-step-idx="idx"
      )
        .ugram-auto-step__header
          DsBadge(tone="neutral" :text="`Step ${idx + 1}`")
          select.ds-field__control.ugram-auto-step__select(
            data-action-field="type"
            :value="step.type"
            @change="onStepTypeChange(idx, $event)"
          )
            option(
              v-for="act in AUTOMATION_ACTION_TYPES"
              :key="act.id"
              :value="act.id"
            ) {{ actionTypeLabel(act) }}
          button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
            v-if="actions.length > 1"
            type="button"
            data-action-remove=""
            aria-label="Remove step"
            @click="removeActionStep(idx)"
          )
            span ×

        template(v-if="step.type === 'telegram.waitReplyAndForward'")
          .ds-field
            label.ds-field__label Target chat
            TelegramPeerPicker(
              mode="single"
              :model-value="step.botPeer"
              :peers="peers"
              :require-send-permission="true"
              select-label="Select Telegram chat…"
              :test-id="`action-bot-peer-${idx}`"
              @update:model-value="updateStep(idx, {botPeer: $event})"
            )

          .ds-field
            label.ds-field__label Message template
            input.ds-field__control(
              type="text"
              data-action-field="template"
              :value="step.template"
              placeholder="{{url}}"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              DsTogglePill(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                variant="subtle"
                size="sm"
                :mono="true"
                :label="v"
                @click="appendTemplateVar(idx, v)"
              )

          .ds-field
            label.ds-field__label Forward replied messages to
            TelegramPeerPicker(
              mode="multi"
              kind-hint="channel"
              :model-value="step.targetPeers"
              :peers="peers"
              :require-send-permission="true"
              add-label="+ Add target channel / chat"
              :test-id="`action-target-peers-${idx}`"
              @update:model-value="updateStep(idx, {targetPeers: $event})"
            )

          DsSwitch.ugram-auto-switch-row(
            :checked="Boolean(step.mediaOnly)"
            label="Only forward media replies"
            data-action-field="mediaOnly"
            @change="updateStep(idx, {mediaOnly: Boolean($event)})"
          )
          DsSwitch.ugram-auto-switch-row(
            :checked="Boolean(step.dropAuthor)"
            label="Hide original sender (drop author)"
            data-action-field="dropAuthor"
            @change="updateStep(idx, {dropAuthor: Boolean($event)})"
          )

        template(v-else-if="step.type === 'telegram.send'")
          .ds-field
            label.ds-field__label Destination Telegram Chat
            TelegramPeerPicker(
              mode="single"
              :model-value="step.peer"
              :peers="peers"
              :require-send-permission="true"
              select-label="Select destination chat…"
              :test-id="`action-send-peer-${idx}`"
              @update:model-value="updateStep(idx, {peer: $event})"
            )
          .ds-field
            label.ds-field__label Message template
            textarea.ds-field__control.ugram-auto-textarea(
              rows="2"
              data-action-field="template"
              :value="step.template"
              placeholder="{{text}} {{url}}"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              DsTogglePill(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                variant="subtle"
                size="sm"
                :mono="true"
                :label="v"
                @click="appendTemplateVar(idx, v)"
              )

        template(v-else-if="step.type === 'telegram.forward'")
          .ds-field
            label.ds-field__label Forward to chats / channels
            TelegramPeerPicker(
              mode="multi"
              kind-hint="channel"
              :model-value="step.targetPeers"
              :peers="peers"
              :require-send-permission="true"
              add-label="+ Add target channel / chat"
              :test-id="`action-forward-peers-${idx}`"
              @update:model-value="updateStep(idx, {targetPeers: $event})"
            )
          DsSwitch.ugram-auto-switch-row(
            :checked="Boolean(step.dropAuthor)"
            label="Hide original sender (drop author)"
            data-action-field="dropAuthor"
            @change="updateStep(idx, {dropAuthor: Boolean($event)})"
          )

        template(v-else-if="step.type === 'bridge.share'")
          .ds-field
            label.ds-field__label Target workspace
            select.ds-field__control(
              data-action-field="target"
              :value="step.target"
              @change="updateStep(idx, {target: $event.target.value})"
            )
              option(
                v-for="mode in MULTIMODAL_MODES"
                :key="mode.id"
                :value="mode.id"
              ) {{ mode.label }}
          .ds-field
            label.ds-field__label Message template
            textarea.ds-field__control.ugram-auto-textarea(
              rows="2"
              data-action-field="template"
              :value="step.template"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              DsTogglePill(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                variant="subtle"
                size="sm"
                :mono="true"
                :label="v"
                @click="appendTemplateVar(idx, v)"
              )
          DsSwitch.ugram-auto-switch-row(
            :checked="Boolean(step.switchTab)"
            label="Switch to target workspace after sharing"
            data-action-field="switchTab"
            @change="updateStep(idx, {switchTab: Boolean($event)})"
          )

        template(v-else)
          .ds-field
            label.ds-field__label {{ step.type === 'clipboard.copy' ? 'Clipboard text template' : 'Notification message template' }}
            input.ds-field__control(
              type="text"
              data-action-field="template"
              :value="step.template"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              DsTogglePill(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                variant="subtle"
                size="sm"
                :mono="true"
                :label="v"
                @click="appendTemplateVar(idx, v)"
              )

    .ugram-auto-errors(v-if="validationErrors.length > 0" role="alert" data-rule-errors="")
      p.ugram-auto-errors__item(v-for="(err, errIdx) in validationErrors" :key="`${err}-${errIdx}`") {{ err }}

  .ugram-auto-editor__footer
    button.ugram-bridge-btn.ugram-bridge-btn--primary(
      type="submit"
      data-rule-action="save"
      :disabled="saving"
    )
      span {{ saving ? 'Saving…' : (liveStatus === 'saved' ? 'Done' : (enabled ? 'Save & Enable' : 'Save Rule')) }}
    button.ugram-bridge-btn.ugram-bridge-btn--subtle(
      type="button"
      data-rule-action="cancel"
      @click="cancelEdit"
    )
      span Cancel
</template>
