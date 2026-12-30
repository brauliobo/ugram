<script>
import {copyTextToClipboard as copyViaClipboard} from '@helpers/clipboard';
import {formatSystemDate} from '@helpers/date';
import {composeShareText} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';

export function formatRelativeTime(timestamp) {
  if(!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if(diffSec < 60) return 'just now';
  if(diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if(diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return formatSystemDate(timestamp);
}

export function deliverShareItem(itemId, target, options) {
  void multimodalController.deliver(itemId, target, options);
}

export function copyShareItem(item) {
  const combined = composeShareText(item.text, item.url);
  if(!combined) {
    multimodalController.showToast('Copy unavailable');
    return;
  }
  void copyViaClipboard(combined, undefined, {rethrow: true}).then(
    () => multimodalController.showToast('Copied to clipboard'),
    () => multimodalController.showToast('Copy unavailable')
  );
}
</script>

<script setup>
import {computed, nextTick, ref, shallowRef, watch} from 'vue';
import {
  MULTIMODAL_MODES,
  getModeMeta
} from '@/ugram/multimodal/constants';
import multimodalController from '@/ugram/multimodal/controller';
import {blobToDataUrl} from '@/ugram/multimodal/telegramBridge';
import AutomationPanel from '@/ugram/multimodal/AutomationPanel.vue';
import DsBadge from '@/vue/common/DsBadge.vue';
import DsTogglePill from '@/vue/common/DsTogglePill.vue';

const DEFAULT_DRAWER_WIDTH_PX = 390;

const props = defineProps({
  snap: {type: Object, required: true}
});

const externalModes = MULTIMODAL_MODES.filter((mode) => mode.id !== 'telegram');

const drawerRef = ref(null);
const activeTab = ref('automations');
const sourceSelectRef = ref(null);
const textAreaRef = ref(null);
const urlInputRef = ref(null);
const fileInputRef = ref(null);
const pendingFiles = ref([]);
let nextPendingFileId = 0;

const isOpen = computed(() => Boolean(props.snap.bridgeOpen));
const historyCount = computed(() => (
  Array.isArray(props.snap.bridgeHistory) ? props.snap.bridgeHistory.length : 0
));
const activeRuleCount = computed(() => {
  const rules = props.snap.automationState?.rules;
  return Array.isArray(rules) ? rules.filter((r) => r.enabled).length : 0;
});
const pendingJobCount = computed(() => {
  const jobs = props.snap.automationState?.pendingJobs;
  return Array.isArray(jobs) ? jobs.length : 0;
});

// Gate feed updates so closed drawer performs zero DOM work and reopening with unchanged history does not rebuild
const feedRendered = ref(false);
const renderedHistory = shallowRef([]);
const hasActiveTelegramChat = ref(false);
let lastFeedKey = '';

function syncDrawerWidth() {
  const measured = drawerRef.value ? Math.round(drawerRef.value.offsetWidth || 0) : 0;
  const widthPx = measured >= 240 && measured <= 720 ? measured : DEFAULT_DRAWER_WIDTH_PX;
  multimodalController.setDrawerWidth(widthPx);
}

watch(
  [
    () => props.snap.bridgeOpen,
    () => props.snap.bridgeHistoryVersion,
    () => props.snap.bridgeHistory?.length,
    () => props.snap.activeMode
  ],
  ([open], prev) => {
    if(!open) return;

    if(!prev || !prev[0]) {
      syncDrawerWidth();
      void nextTick(() => {
        if(props.snap.bridgeOpen) {
          syncDrawerWidth();
        }
      });
    }

    if(sourceSelectRef.value && document.activeElement !== sourceSelectRef.value && sourceSelectRef.value.value !== props.snap.activeMode) {
      sourceSelectRef.value.value = props.snap.activeMode;
    }

    const activeChat = Boolean(window.appImManager?.chat?.peerId);
    const history = Array.isArray(props.snap.bridgeHistory) ? props.snap.bridgeHistory : [];
    const nextKey = `${props.snap.bridgeHistoryVersion ?? history.length}:${activeChat ? 1 : 0}`;
    if(nextKey !== lastFeedKey) {
      lastFeedKey = nextKey;
      hasActiveTelegramChat.value = activeChat;
      renderedHistory.value = history.slice();
      feedRendered.value = true;
    }
  },
  {immediate: true}
);

function selectTab(tab) {
  activeTab.value = tab;
}

function clearHistory() {
  void multimodalController.clearHistory();
}

function closeBridge() {
  multimodalController.closeBridge();
}

function triggerFilePicker() {
  fileInputRef.value?.click();
}

function removePendingFile(id) {
  pendingFiles.value = pendingFiles.value.filter((fileObj) => fileObj.id !== id);
}

async function ingestBrowserFiles(fileList) {
  if(!fileList || !fileList.length) return;
  const next = pendingFiles.value.slice();
  for(const file of Array.from(fileList)) {
    const dataUrl = await blobToDataUrl(file, file.type || 'application/octet-stream');
    if(dataUrl) {
      next.push({
        id: ++nextPendingFileId,
        name: file.name || `pasted-${Date.now()}`,
        mime: file.type || 'application/octet-stream',
        dataUrl,
        size: file.size || 0
      });
    }
  }
  pendingFiles.value = next;
}

function onFileChange() {
  const input = fileInputRef.value;
  if(!input) return;
  void ingestBrowserFiles(input.files);
  input.value = '';
}

function onPaste(event) {
  const pastedFiles = event.clipboardData?.files;
  if(pastedFiles && pastedFiles.length) {
    void ingestBrowserFiles(pastedFiles);
  }
}

async function submitComposer(target) {
  const text = (textAreaRef.value?.value || '').trim();
  const url = (urlInputRef.value?.value || '').trim();
  const files = pendingFiles.value.map(({name, mime, dataUrl, size}) => ({name, mime, dataUrl, size}));
  if(!text && !url && !files.length) {
    multimodalController.showToast('Add text, a URL, or a file to share', 'warn');
    return;
  }
  const snap = multimodalController.getState();
  const source = sourceSelectRef.value?.value || snap.activeMode || 'telegram';
  await multimodalController.share({
    source,
    target,
    text,
    url,
    files,
    switchTab: target !== 'telegram' || snap.activeMode !== 'telegram',
    openIntent: !snap.isElectronMultimodal && target !== 'telegram'
  });
  if(textAreaRef.value) textAreaRef.value.value = '';
  if(urlInputRef.value) urlInputRef.value.value = '';
  pendingFiles.value = [];
}
</script>

<template lang="pug">
aside#ugram-bridge-drawer.ugram-bridge-drawer(
  ref="drawerRef"
  :hidden="!isOpen"
  aria-label="Automations and Share Bridge"
)
  .ugram-bridge-drawer__header
    .ds-segmented(role="tablist" aria-label="Drawer sections")
      button.ds-segmented__item(
        type="button"
        role="tab"
        data-drawer-tab="automations"
        :aria-selected="activeTab === 'automations' ? 'true' : 'false'"
        :class="{'is-active': activeTab === 'automations'}"
        @click="selectTab('automations')"
      )
        span Automations
        DsBadge(v-if="activeRuleCount > 0" tone="accent" :compact="true" :text="activeRuleCount")
        DsBadge(v-if="pendingJobCount > 0" tone="warn-solid" :compact="true" :text="pendingJobCount")
      button.ds-segmented__item(
        type="button"
        role="tab"
        data-drawer-tab="bridge"
        :aria-selected="activeTab === 'bridge' ? 'true' : 'false'"
        :class="{'is-active': activeTab === 'bridge'}"
        @click="selectTab('bridge')"
      )
        span Quick Share
        DsBadge(v-if="historyCount > 0" tone="accent" :compact="true" :text="historyCount")

    .ugram-bridge-drawer__header-actions
      button.ugram-bridge-btn.ugram-bridge-btn--ghost(
        type="button"
        data-bridge-action="clear"
        :hidden="activeTab !== 'bridge'"
        :disabled="historyCount === 0"
        @click="clearHistory"
      )
        span Clear
      button.ugram-bridge-btn.ugram-bridge-btn--icon(
        type="button"
        title="Close Drawer"
        data-bridge-action="close"
        aria-label="Close Drawer"
        @click="closeBridge"
      )
        svg.ugram-multimodal-icon.ugram-multimodal-icon--close(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
          path(d="M18 6L6 18M6 6l12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")

  .ugram-bridge-drawer__pane(
    role="tabpanel"
    data-drawer-panel="automations"
    :hidden="activeTab !== 'automations'"
  )
    AutomationPanel(:snap="snap" :format-time="formatRelativeTime")

  .ugram-bridge-drawer__pane.ugram-bridge-drawer__pane--scrollable(
    role="tabpanel"
    data-drawer-panel="bridge"
    :hidden="activeTab !== 'bridge'"
  )
    .ugram-bridge-composer
      .ugram-bridge-composer__row
        label.ugram-bridge-composer__label Source
        select.ugram-bridge-composer__select(
          ref="sourceSelectRef"
          data-bridge-field="source"
        )
          option(
            v-for="mode in MULTIMODAL_MODES"
            :key="mode.id"
            :value="mode.id"
          ) {{ mode.label }}

      textarea.ugram-bridge-composer__textarea(
        ref="textAreaRef"
        data-bridge-field="text"
        rows="3"
        placeholder="Write or paste text/images to bridge across Telegram, X, WhatsApp, and Reddit…"
        @paste="onPaste"
      )

      input.ugram-bridge-composer__input(
        ref="urlInputRef"
        type="url"
        data-bridge-field="url"
        placeholder="Optional link URL (https://…)"
      )

      .ugram-bridge-composer__files
        button.ugram-bridge-btn.ugram-bridge-btn--subtle(
          type="button"
          data-bridge-action="attach"
          @click="triggerFilePicker"
        )
          span Attach files
        input(
          ref="fileInputRef"
          type="file"
          multiple
          hidden
          data-bridge-field="files"
          @change="onFileChange"
        )
        .ugram-bridge-composer__file-chips
          DsTogglePill(
            v-for="fileObj in pendingFiles"
            :key="fileObj.id"
            variant="subtle"
            size="sm"
            :removable="true"
            :label="fileObj.name"
            :remove-label="`Remove ${fileObj.name}`"
            @remove="removePendingFile(fileObj.id)"
          )

      .ugram-bridge-composer__targets
        button.ugram-bridge-btn.ugram-bridge-btn--target(
          v-for="mode in MULTIMODAL_MODES"
          :key="mode.id"
          type="button"
          :class="`ugram-bridge-btn--${mode.id}`"
          :data-bridge-send="mode.id"
          @click="submitComposer(mode.id)"
        )
          span Send to {{ mode.label }}

    .ugram-bridge-feed-section
      h3.ugram-bridge-feed-section__heading Recent Bridge Items
      .ugram-bridge-feed
        template(v-if="feedRendered")
          p.ugram-bridge-feed__empty(v-if="renderedHistory.length === 0") No shared items yet. Share a Telegram message or compose above.
          article.ugram-bridge-card(
            v-for="item in renderedHistory"
            :key="item.id"
            :data-share-id="item.id"
          )
            .ugram-bridge-card__meta
              span.ugram-bridge-card__route {{ getModeMeta(item.source).label }} → {{ getModeMeta(item.target).label }}
              span.ugram-bridge-card__time {{ formatRelativeTime(item.createdAt) }}
            .ugram-bridge-card__author(v-if="item.author || item.title") {{ item.author || item.title }}
            p.ugram-bridge-card__text(v-if="item.text") {{ item.text }}
            a.ugram-bridge-card__url(
              v-if="item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
            ) {{ item.url }}
            .ugram-bridge-card__thumbs(v-if="Array.isArray(item.files) && item.files.length")
              template(v-for="(f, fIdx) in item.files.slice(0, 4)" :key="fIdx")
                img.ugram-bridge-card__thumb(
                  v-if="f.dataUrl && f.mime && f.mime.startsWith('image/')"
                  :src="f.dataUrl"
                  :alt="f.name || 'Shared image'"
                )
                DsBadge(v-else tone="neutral" :text="f.name || 'File'")
            .ugram-bridge-card__actions
              button.ugram-bridge-btn.ugram-bridge-btn--mini(
                type="button"
                data-bridge-deliver="telegram"
                @click="deliverShareItem(item.id, 'telegram', {delivery: 'picker'})"
              )
                span → Telegram
              button.ugram-bridge-btn.ugram-bridge-btn--mini(
                v-if="hasActiveTelegramChat"
                type="button"
                data-bridge-deliver="telegram-active"
                @click="deliverShareItem(item.id, 'telegram', {delivery: 'active-chat'})"
              )
                span → Current Chat
              button.ugram-bridge-btn.ugram-bridge-btn--mini(
                v-for="mode in externalModes"
                :key="mode.id"
                type="button"
                :class="`ugram-bridge-btn--${mode.id}`"
                :data-bridge-deliver="mode.id"
                @click="deliverShareItem(item.id, mode.id)"
              )
                span → {{ mode.label }}
              button.ugram-bridge-btn.ugram-bridge-btn--mini.ugram-bridge-btn--ghost(
                type="button"
                :data-bridge-copy="item.id"
                @click="copyShareItem(item)"
              )
                span Copy
</template>
