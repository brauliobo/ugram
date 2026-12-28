<script setup vapor>
import {computed, ref, watch} from 'vue';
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

const props = defineProps({
  rule: {type: Object, required: true},
  peers: {type: Array, default: () => []},
  saving: {type: Boolean, default: false}
});

const emit = defineEmits(['save', 'cancel']);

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

// Validation state
const validationErrors = ref([]);
const submittedOnce = ref(false);

function createDefaultActionForType(type) {
  if(type === 'telegram.waitReplyAndForward') {
    return {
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
      type: 'telegram.forward',
      targetPeers: [],
      dropAuthor: false
    };
  }
  if(type === 'bridge.share') {
    return {
      type: 'bridge.share',
      target: 'telegram',
      template: '{{text}}\n{{url}}',
      switchTab: false
    };
  }
  if(type === 'clipboard.copy') {
    return {
      type: 'clipboard.copy',
      template: '{{url}}'
    };
  }
  if(type === 'notify') {
    return {
      type: 'notify',
      template: 'Automation triggered from {{source}}'
    };
  }
  return {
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
  const type = raw?.type || 'telegram.send';
  if(type === 'telegram.waitReplyAndForward') {
    return {
      type,
      botPeer: raw.botPeerId !== null && raw.botPeerId !== undefined && raw.botPeerId !== ''
        ? {peerId: raw.botPeerId, title: raw.botPeerTitle || `Bot ${raw.botPeerId}`, kind: 'bot', username: ''}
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
      type,
      peer: raw.peerId !== null && raw.peerId !== undefined && raw.peerId !== ''
        ? {peerId: raw.peerId, title: raw.peerTitle || `Chat ${raw.peerId}`, kind: '', username: ''}
        : null,
      template: typeof raw.template === 'string' ? raw.template : '{{url}}'
    };
  }
  if(type === 'telegram.forward') {
    return {
      type,
      targetPeers: toTargetPeerChips(raw),
      dropAuthor: Boolean(raw.dropAuthor)
    };
  }
  if(type === 'bridge.share') {
    return {
      type,
      target: raw.target || 'telegram',
      template: typeof raw.template === 'string' ? raw.template : '{{text}}\n{{url}}',
      switchTab: Boolean(raw.switchTab)
    };
  }
  if(type === 'clipboard.copy') {
    return {
      type,
      template: typeof raw.template === 'string' ? raw.template : '{{url}}'
    };
  }
  return {
    type: 'notify',
    template: typeof raw.template === 'string' ? raw.template : 'Automation triggered from {{source}}'
  };
}

function hydrateFromRule(input) {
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
}

watch(() => props.rule, (nextRule) => {
  hydrateFromRule(nextRule);
}, {immediate: true});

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

function onEnabledChange(event) {
  enabled.value = Boolean(event.target?.checked);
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

function onScanLikesChange(event) {
  triggerScanLikesPage.value = Boolean(event.target?.checked);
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
  next[idx] = createDefaultActionForType(nextType);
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

function submitRule() {
  submittedOnce.value = true;
  const payload = buildRulePayload();
  const result = validateAutomationRule(payload);
  validationErrors.value = result.errors;
  if(!result.valid) {
    return;
  }
  emit('save', payload);
}

function cancelEdit() {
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
      label.ugram-auto-checkbox.ugram-auto-checkbox--inline
        input(
          type="checkbox"
          data-rule-field="enabled"
          :checked="enabled"
          @change="onEnabledChange"
        )
        span Enabled
    button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
      type="button"
      data-rule-action="cancel-top"
      @click="cancelEdit"
    )
      span Back

  .ugram-auto-editor__body
    .ugram-auto-field
      label.ugram-auto-label Name
      input.ugram-bridge-composer__input(
        type="text"
        maxlength="120"
        data-rule-field="name"
        :value="name"
        placeholder="e.g. X Likes → Bot → My Channels"
        @input="onNameInput"
      )

    .ugram-auto-field
      label.ugram-auto-label Description (optional)
      input.ugram-bridge-composer__input(
        type="text"
        maxlength="400"
        data-rule-field="description"
        :value="description"
        placeholder="Short note about what this automation does"
        @input="onDescriptionInput"
      )

    section.ugram-auto-section
      h4.ugram-auto-section__title 1. When (Trigger)
      .ugram-auto-field
        select.ugram-bridge-composer__input(
          data-rule-field="triggerType"
          :value="triggerType"
          @change="onTriggerTypeChange"
        )
          option(
            v-for="trig in AUTOMATION_TRIGGER_TYPES"
            :key="trig.id"
            :value="trig.id"
          ) {{ trig.label }}
        p.ugram-auto-hint {{ activeTriggerMeta.description }}

      .ugram-auto-subfields(v-if="triggerType === 'telegram.incoming'")
        .ugram-auto-field
          label.ugram-auto-label Source Chat / Bot (optional — blank watches all)
          TelegramPeerPicker(
            mode="single"
            :model-value="triggerSourcePeer"
            :peers="peers"
            select-label="Any Telegram chat (click to filter)…"
            test-id="trigger-source-peer"
            @update:model-value="onTriggerSourcePeerChange"
          )
        .ugram-auto-field
          label.ugram-auto-label Media filter
          select.ugram-bridge-composer__input(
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
        label.ugram-auto-checkbox
          input(
            type="checkbox"
            data-rule-field="scanLikesPage"
            :checked="triggerScanLikesPage"
            @change="onScanLikesChange"
          )
          span Also scan X Likes page when opened

      .ugram-auto-subfields(v-if="triggerType === 'whatsapp.incoming'")
        .ugram-auto-field
          label.ugram-auto-label Filter by sender name (optional)
          input.ugram-bridge-composer__input(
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
        span.ugram-auto-pill(v-if="activeFilterCount > 0") {{ activeFilterCount }}
        span.ugram-auto-collapsible-btn__chev {{ filtersOpen ? '▾' : '▸' }}

      .ugram-auto-subfields(v-if="filtersOpen" data-rule-section="filters")
        label.ugram-auto-checkbox
          input(
            type="checkbox"
            data-rule-field="dedupe"
            :checked="filterDedupe"
            @change="filterDedupe = Boolean($event.target.checked)"
          )
          span Remember processed items (no duplicates)
        label.ugram-auto-checkbox
          input(
            type="checkbox"
            data-rule-field="onlyWithMedia"
            :checked="filterOnlyWithMedia"
            @change="filterOnlyWithMedia = Boolean($event.target.checked)"
          )
          span Only with media
        label.ugram-auto-checkbox
          input(
            type="checkbox"
            data-rule-field="onlyWithLinks"
            :checked="filterOnlyWithLinks"
            @change="filterOnlyWithLinks = Boolean($event.target.checked)"
          )
          span Only with links
        .ugram-auto-field
          label.ugram-auto-label Allowed domains (comma-separated)
          input.ugram-bridge-composer__input(
            type="text"
            data-rule-field="domains"
            :value="filterDomainsText"
            placeholder="e.g. x.com, twitter.com"
            @input="filterDomainsText = $event.target.value"
          )
        .ugram-auto-field
          label.ugram-auto-label Must include keywords
          input.ugram-bridge-composer__input(
            type="text"
            data-rule-field="keywordIncludes"
            :value="filterKeywordIncludesText"
            placeholder="e.g. video, release"
            @input="filterKeywordIncludesText = $event.target.value"
          )
        .ugram-auto-field
          label.ugram-auto-label Exclude keywords
          input.ugram-bridge-composer__input(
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

      .ugram-auto-step(
        v-for="(step, idx) in actions"
        :key="idx"
        :data-action-step-idx="idx"
      )
        .ugram-auto-step__header
          span.ugram-auto-step__badge Step {{ idx + 1 }}
          select.ugram-bridge-composer__input.ugram-auto-step__select(
            data-action-field="type"
            :value="step.type"
            @change="onStepTypeChange(idx, $event)"
          )
            option(
              v-for="act in AUTOMATION_ACTION_TYPES"
              :key="act.id"
              :value="act.id"
            ) {{ act.label }}
          button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
            v-if="actions.length > 1"
            type="button"
            data-action-remove=""
            aria-label="Remove step"
            @click="removeActionStep(idx)"
          )
            span ×

        template(v-if="step.type === 'telegram.waitReplyAndForward'")
          .ugram-auto-field
            label.ugram-auto-label Bot / Chat to send link to
            TelegramPeerPicker(
              mode="single"
              kind-hint="bot"
              :model-value="step.botPeer"
              :peers="peers"
              select-label="Select Telegram bot or chat…"
              :test-id="`action-bot-peer-${idx}`"
              @update:model-value="updateStep(idx, {botPeer: $event})"
            )

          .ugram-auto-field
            label.ugram-auto-label Message template sent to bot
            input.ugram-bridge-composer__input(
              type="text"
              data-action-field="template"
              :value="step.template"
              placeholder="{{url}}"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              button.ugram-auto-var-chip(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                type="button"
                @click="appendTemplateVar(idx, v)"
              ) {{ v }}

          .ugram-auto-field
            label.ugram-auto-label Forward replied messages to
            TelegramPeerPicker(
              mode="multi"
              kind-hint="channel"
              :model-value="step.targetPeers"
              :peers="peers"
              add-label="+ Add target channel / chat"
              :test-id="`action-target-peers-${idx}`"
              @update:model-value="updateStep(idx, {targetPeers: $event})"
            )

          label.ugram-auto-checkbox
            input(
              type="checkbox"
              data-action-field="mediaOnly"
              :checked="step.mediaOnly"
              @change="updateStep(idx, {mediaOnly: Boolean($event.target.checked)})"
            )
            span Only forward media replies
          label.ugram-auto-checkbox
            input(
              type="checkbox"
              data-action-field="dropAuthor"
              :checked="step.dropAuthor"
              @change="updateStep(idx, {dropAuthor: Boolean($event.target.checked)})"
            )
            span Hide original sender (drop author)

        template(v-else-if="step.type === 'telegram.send'")
          .ugram-auto-field
            label.ugram-auto-label Destination Telegram Chat
            TelegramPeerPicker(
              mode="single"
              :model-value="step.peer"
              :peers="peers"
              select-label="Select destination chat…"
              :test-id="`action-send-peer-${idx}`"
              @update:model-value="updateStep(idx, {peer: $event})"
            )
          .ugram-auto-field
            label.ugram-auto-label Message template
            textarea.ugram-bridge-composer__textarea(
              rows="2"
              data-action-field="template"
              :value="step.template"
              placeholder="{{text}} {{url}}"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              button.ugram-auto-var-chip(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                type="button"
                @click="appendTemplateVar(idx, v)"
              ) {{ v }}

        template(v-else-if="step.type === 'telegram.forward'")
          .ugram-auto-field
            label.ugram-auto-label Forward to chats / channels
            TelegramPeerPicker(
              mode="multi"
              kind-hint="channel"
              :model-value="step.targetPeers"
              :peers="peers"
              add-label="+ Add target channel / chat"
              :test-id="`action-forward-peers-${idx}`"
              @update:model-value="updateStep(idx, {targetPeers: $event})"
            )
          label.ugram-auto-checkbox
            input(
              type="checkbox"
              data-action-field="dropAuthor"
              :checked="step.dropAuthor"
              @change="updateStep(idx, {dropAuthor: Boolean($event.target.checked)})"
            )
            span Hide original sender (drop author)

        template(v-else-if="step.type === 'bridge.share'")
          .ugram-auto-field
            label.ugram-auto-label Target workspace
            select.ugram-bridge-composer__input(
              data-action-field="target"
              :value="step.target"
              @change="updateStep(idx, {target: $event.target.value})"
            )
              option(
                v-for="mode in MULTIMODAL_MODES"
                :key="mode.id"
                :value="mode.id"
              ) {{ mode.label }}
          .ugram-auto-field
            label.ugram-auto-label Message template
            textarea.ugram-bridge-composer__textarea(
              rows="2"
              data-action-field="template"
              :value="step.template"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              button.ugram-auto-var-chip(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                type="button"
                @click="appendTemplateVar(idx, v)"
              ) {{ v }}
          label.ugram-auto-checkbox
            input(
              type="checkbox"
              data-action-field="switchTab"
              :checked="step.switchTab"
              @change="updateStep(idx, {switchTab: Boolean($event.target.checked)})"
            )
            span Switch to target workspace after sharing

        template(v-else)
          .ugram-auto-field
            label.ugram-auto-label {{ step.type === 'clipboard.copy' ? 'Clipboard text template' : 'Notification message template' }}
            input.ugram-bridge-composer__input(
              type="text"
              data-action-field="template"
              :value="step.template"
              @input="updateStep(idx, {template: $event.target.value})"
            )
            .ugram-auto-var-chips
              button.ugram-auto-var-chip(
                v-for="v in AUTOMATION_TEMPLATE_VARIABLES"
                :key="v"
                type="button"
                @click="appendTemplateVar(idx, v)"
              ) {{ v }}

    .ugram-auto-errors(v-if="validationErrors.length > 0" role="alert" data-rule-errors="")
      p.ugram-auto-errors__item(v-for="(err, errIdx) in validationErrors" :key="errIdx") {{ err }}

  .ugram-auto-editor__footer
    button.ugram-bridge-btn.ugram-bridge-btn--primary(
      type="submit"
      data-rule-action="save"
      :disabled="saving"
    )
      span {{ saving ? 'Saving…' : (enabled ? 'Save & Enable' : 'Save Rule') }}
    button.ugram-bridge-btn.ugram-bridge-btn--subtle(
      type="button"
      data-rule-action="cancel"
      @click="cancelEdit"
    )
      span Cancel
</template>
