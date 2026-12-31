<script setup>
import {computed, onBeforeUnmount, onMounted, ref, shallowRef} from 'vue';
import {
  MULTIMODAL_MODES,
  getElectronMultimodalApi,
  getElectronWindowControls,
  getModeMeta
} from '@/ugram/multimodal/constants';
import {
  TAB_DRAG_THRESHOLD_PX,
  TAB_SETTLE_DURATION_MS,
  computeDragTabLayout,
  loadTabOrder,
  reorderArray,
  saveTabOrder
} from '@/ugram/multimodal/tabOrder';
import multimodalController from '@/ugram/multimodal/controller';
import AccountMenu from '@/ugram/multimodal/AccountMenu.vue';
import BridgeDrawer from '@/ugram/multimodal/BridgeDrawer.vue';
import {
  copyShareItem,
  deliverShareItem,
  formatRelativeTime
} from '@/ugram/multimodal/bridgeDrawerActions';

const props = defineProps({
  isShellHost: {type: Boolean, default: false},
  onStateSync: {type: Function, default: null}
});

const PLATFORM_PATHS = {
  telegram: 'M20.665 3.717l-17.73 6.837c-1.21.486-1.203 1.161-.222 1.462l4.552 1.42 10.532-6.645c.498-.303.953-.14.579.192l-8.533 7.701h-.002l.002.001-.314 4.692c.46 0 .663-.211.921-.46l2.211-2.15 4.599 3.397c.848.467 1.457.227 1.668-.785l3.019-14.228c.309-1.239-.473-1.8-1.282-1.434z',
  x: 'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  reddit: 'M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2zm5.8 11.33c.04.22.06.45.06.67 0 2.58-2.63 4.67-5.86 4.67s-5.86-2.09-5.86-4.67c0-.22.02-.45.06-.67a1.48 1.48 0 0 1-.66-1.23 1.5 1.5 0 0 1 2.52-1.1 7.12 7.12 0 0 1 3.63-1.15l.69-3.24a.36.36 0 0 1 .43-.28l2.29.49a1.08 1.08 0 1 1-.14.68l-2.02-.43-.59 2.78a7.08 7.08 0 0 1 3.59 1.15 1.5 1.5 0 1 1 1.86 2.33zM9.67 12.67a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm4.66 0a1.08 1.08 0 1 0 0 2.16 1.08 1.08 0 0 0 0-2.16zm-4.53 3.43a.36.36 0 0 0 .02.51c.64.59 1.54.84 2.18.84s1.54-.25 2.18-.84a.36.36 0 1 0-.49-.53c-.48.44-1.17.65-1.69.65s-1.21-.21-1.69-.65a.36.36 0 0 0-.51.02z',
  whatsapp: 'M12.031 2C6.508 2 2.016 6.492 2.016 12.015c0 1.765.462 3.489 1.339 5.008L2 22l5.106-1.339a9.975 9.975 0 0 0 4.925 1.298h.004c5.522 0 10.015-4.492 10.015-10.015A9.953 9.953 0 0 0 19.12 4.93 9.95 9.95 0 0 0 12.031 2zm5.812 14.139c-.245.69-1.428 1.318-1.976 1.402-.505.076-1.143.108-1.844-.115-.425-.135-.97-.316-1.668-.618-2.936-1.268-4.853-4.225-5-4.42-.147-.195-1.193-1.588-1.193-3.03 0-1.442.755-2.15 1.023-2.443.268-.293.585-.366.78-.366.195 0 .39.002.561.01.18.009.422-.068.66.504.244.586.83 2.028.903 2.174.073.147.122.318.024.513-.097.195-.146.318-.293.489-.146.17-.308.381-.439.512-.147.147-.3.306-.129.6.171.293.76 1.253 1.632 2.03 1.121.999 2.066 1.309 2.359 1.456.293.146.464.122.635-.073.17-.196.732-.855.928-1.148.195-.293.39-.244.659-.146.268.097 1.708.806 2 .952.293.147.488.22.561.342.074.122.074.708-.171 1.398z'
};

const externalModes = MULTIMODAL_MODES.filter((mode) => mode.id !== 'telegram');
const modesById = new Map(MULTIMODAL_MODES.map((mode) => [mode.id, mode]));

const snap = shallowRef(multimodalController.getState());
const tabsNavRef = ref(null);
const accountBtnRef = ref(null);
const quickInputRef = ref(null);
const tabOrder = ref(loadTabOrder());
const orderedModes = computed(() => (
  tabOrder.value.map((id) => modesById.get(id)).filter(Boolean)
));

const dragUi = ref({
  active: false,
  settling: false,
  draggingId: null,
  dragDeltaX: 0,
  offsetsById: {}
});

let dragSession = null;
let settleTimer = null;
let suppressTabClickUntil = 0;

function clearDragListeners() {
  window.removeEventListener('pointermove', onTabPointerMove);
  window.removeEventListener('pointerup', onTabPointerUp);
  window.removeEventListener('pointercancel', onTabPointerCancel);
  window.removeEventListener('keydown', onTabDragKeyDown);
}

function resetDragState() {
  clearDragListeners();
  if(settleTimer) {
    window.clearTimeout(settleTimer);
    settleTimer = null;
  }
  if(dragSession?.tabEl && dragSession.captured) {
    try {
      dragSession.tabEl.releasePointerCapture?.(dragSession.pointerId);
    } catch(_err) {}
  }
  dragSession = null;
  dragUi.value = {
    active: false,
    settling: false,
    draggingId: null,
    dragDeltaX: 0,
    offsetsById: {}
  };
}

function measureTabStrip(navEl) {
  const buttons = Array.from(navEl.querySelectorAll('.ugram-multimodal-tab'));
  const rects = buttons.map((btn) => {
    const r = btn.getBoundingClientRect();
    return {
      id: btn.dataset.ugramMode || '',
      left: r.left,
      width: r.width
    };
  });
  let gap = 4;
  if(rects.length >= 2) {
    gap = Math.max(0, Math.round(rects[1].left - (rects[0].left + rects[0].width)));
  } else {
    const parsed = Number.parseFloat(window.getComputedStyle(navEl).columnGap || window.getComputedStyle(navEl).gap);
    if(Number.isFinite(parsed) && parsed >= 0) {
      gap = parsed;
    }
  }
  return {rects, gap};
}

function finishTabDrag(commit) {
  const session = dragSession;
  if(!session) return;
  clearDragListeners();
  if(session.tabEl && session.captured) {
    try {
      session.tabEl.releasePointerCapture?.(session.pointerId);
    } catch(_err) {}
  }
  if(!session.started) {
    dragSession = null;
    return;
  }
  suppressTabClickUntil = Date.now() + 250;
  const finalTargetIndex = commit ? session.targetIndex : session.fromIndex;
  const finalSettleX = commit ? session.settleDeltaX : 0;
  const finalOffsets = commit ? session.offsetsById : {};
  dragUi.value = {
    active: true,
    settling: true,
    draggingId: session.modeId,
    dragDeltaX: finalSettleX,
    offsetsById: finalOffsets
  };
  dragSession = null;
  if(settleTimer) {
    window.clearTimeout(settleTimer);
  }
  settleTimer = window.setTimeout(() => {
    settleTimer = null;
    if(commit && finalTargetIndex !== session.fromIndex) {
      const next = reorderArray(tabOrder.value, session.fromIndex, finalTargetIndex);
      tabOrder.value = saveTabOrder(next);
    }
    dragUi.value = {
      active: false,
      settling: false,
      draggingId: null,
      dragDeltaX: 0,
      offsetsById: {}
    };
  }, TAB_SETTLE_DURATION_MS);
}

function onTabPointerMove(event) {
  if(!dragSession || event.pointerId !== dragSession.pointerId) return;
  const rawDeltaX = event.clientX - dragSession.startX;
  if(!dragSession.started) {
    if(Math.abs(rawDeltaX) < TAB_DRAG_THRESHOLD_PX) return;
    dragSession.started = true;
    try {
      dragSession.tabEl?.setPointerCapture?.(dragSession.pointerId);
      dragSession.captured = true;
    } catch(_err) {}
  }
  const layout = computeDragTabLayout({
    rects: dragSession.rects,
    gap: dragSession.gap,
    fromIndex: dragSession.fromIndex,
    deltaX: rawDeltaX
  });
  dragSession.targetIndex = layout.targetIndex;
  dragSession.settleDeltaX = layout.settleDeltaX;
  dragSession.offsetsById = layout.offsetsById;
  dragUi.value = {
    active: true,
    settling: false,
    draggingId: dragSession.modeId,
    dragDeltaX: layout.clampedDeltaX,
    offsetsById: layout.offsetsById
  };
}

function onTabPointerUp(event) {
  if(!dragSession || event.pointerId !== dragSession.pointerId) return;
  finishTabDrag(true);
}

function onTabPointerCancel(event) {
  if(!dragSession || event.pointerId !== dragSession.pointerId) return;
  finishTabDrag(false);
}

function onTabDragKeyDown(event) {
  if(event.key === 'Escape' && dragSession) {
    event.preventDefault();
    finishTabDrag(false);
  }
}

function onTabPointerDown(modeId, event) {
  if(event.button !== 0 || event.isPrimary === false) return;
  if(settleTimer) {
    resetDragState();
  }
  const navEl = tabsNavRef.value;
  if(!navEl) return;
  const {rects, gap} = measureTabStrip(navEl);
  const fromIndex = rects.findIndex((r) => r.id === modeId);
  if(fromIndex === -1 || rects.length < 2) return;
  dragSession = {
    modeId,
    pointerId: event.pointerId,
    tabEl: event.currentTarget,
    captured: false,
    startX: event.clientX,
    rects,
    gap,
    fromIndex,
    targetIndex: fromIndex,
    settleDeltaX: 0,
    offsetsById: {},
    started: false
  };
  window.addEventListener('pointermove', onTabPointerMove);
  window.addEventListener('pointerup', onTabPointerUp);
  window.addEventListener('pointercancel', onTabPointerCancel);
  window.addEventListener('keydown', onTabDragKeyDown);
}

function tabStyle(modeId) {
  if(!dragUi.value.active) return undefined;
  if(dragUi.value.draggingId === modeId) {
    return {transform: `translate3d(${dragUi.value.dragDeltaX}px, 0, 0)`};
  }
  const shift = dragUi.value.offsetsById[modeId] || 0;
  return {transform: `translate3d(${shift}px, 0, 0)`};
}

const unsubState = multimodalController.subscribe((nextSnap) => {
  snap.value = nextSnap;
  props.onStateSync?.(nextSnap);
});

onBeforeUnmount(() => {
  resetDragState();
  unsubState?.();
});

const activeMode = computed(() => snap.value.activeMode || 'telegram');
const activeMeta = computed(() => getModeMeta(activeMode.value));
const activeViewInfo = computed(() => snap.value.views?.[activeMode.value] || {});
const isExternal = computed(() => activeMode.value !== 'telegram');

const backDisabled = computed(() => (
  snap.value.isElectronMultimodal ? !activeViewInfo.value.canGoBack : false
));
const forwardDisabled = computed(() => (
  snap.value.isElectronMultimodal ? !activeViewInfo.value.canGoForward : false
));
const urlText = computed(() => (
  activeViewInfo.value.loading ?
    `Loading ${activeMeta.value.label}…` :
    (activeViewInfo.value.url || activeMeta.value.url)
));
const urlTitle = computed(() => activeViewInfo.value.url || activeMeta.value.url);

const activeAccounts = computed(() => (
  Array.isArray(activeViewInfo.value.accounts) ? activeViewInfo.value.accounts : []
));
const activeAccount = computed(() => (
  activeAccounts.value.find((a) => a.id === activeViewInfo.value.activeAccountId) || activeAccounts.value[0]
));
const accountLabel = computed(() => activeAccount.value?.label || 'Account 1');
const accountTitle = computed(() => (
  activeAccount.value?.subtitle ?
    `${accountLabel.value} (${activeAccount.value.subtitle}) — Switch or manage accounts` :
    'Switch or manage accounts'
));

const automationMasterEnabled = computed(() => (
  snap.value.automationState?.masterEnabled !== false
));
const activeRuleCount = computed(() => {
  const rules = snap.value.automationState?.rules;
  return Array.isArray(rules) ? rules.filter((r) => r.enabled).length : 0;
});
const pendingJobCount = computed(() => {
  const jobs = snap.value.automationState?.pendingJobs;
  return Array.isArray(jobs) ? jobs.length : 0;
});
const isAutomationLive = computed(() => (
  automationMasterEnabled.value && activeRuleCount.value > 0
));
const automationButtonTitle = computed(() => {
  const base = 'Automations & Share Bridge (Ctrl+Shift+B)';
  if(pendingJobCount.value > 0) {
    return `${base} — ${pendingJobCount.value} waiting on bot reply`;
  }
  if(activeRuleCount.value > 0) {
    return `${base} — ${activeRuleCount.value} active ${activeRuleCount.value === 1 ? 'rule' : 'rules'}`;
  }
  return base;
});

const viewportHidden = computed(() => (
  activeMode.value === 'telegram' && !props.isShellHost && !snap.value.isolatedShell
));
const viewportMode = computed(() => (viewportHidden.value ? undefined : activeMode.value));
const showElectronPlaceholder = computed(() => isExternal.value && Boolean(snap.value.isElectronMultimodal));
const showWebCompanion = computed(() => isExternal.value && !snap.value.isElectronMultimodal);

const companionFeed = computed(() => (
  showWebCompanion.value && Array.isArray(snap.value.bridgeHistory) ?
    snap.value.bridgeHistory.slice(0, 5) :
    []
));
const hasActiveTelegramChat = computed(() => Boolean(window.appImManager?.chat?.peerId));

const hasToast = computed(() => Boolean(snap.value.lastToast && snap.value.lastToast.message));
const toastMessage = computed(() => snap.value.lastToast?.message || '');
const toastKind = computed(() => snap.value.lastToast?.kind || 'info');

const electronWindowControls = computed(() => getElectronWindowControls());
const usesNativeAccountPopover = computed(() => (
  typeof getElectronMultimodalApi()?.setAccountPopover === 'function'
));
const showShellWindowControls = computed(() => (
  props.isShellHost && Boolean(electronWindowControls.value?.isCustomWindow)
));
const windowControlsPlatform = computed(() => electronWindowControls.value?.platform || '');

function tabUnread(modeId) {
  return Number(snap.value.views?.[modeId]?.unreadCount) || 0;
}

function formatBadge(count) {
  return count > 99 ? '99+' : String(count);
}

function switchMode(modeId) {
  if(Date.now() < suppressTabClickUntil) {
    return;
  }
  void multimodalController.switchMode(modeId);
}

function goBack() {
  void multimodalController.goBack();
}

function goForward() {
  void multimodalController.goForward();
}

function reload(mode) {
  void multimodalController.reload(mode);
}

function openExternalView(mode) {
  void multimodalController.openExternalView(mode);
}

function toggleAccountMenu() {
  if(usesNativeAccountPopover.value) {
    const rect = accountBtnRef.value?.getBoundingClientRect?.();
    const popoverPadX = 12;
    const menuWidth = 280;
    const accountsCount = Math.max(1, activeAccounts.value.length);
    const estimatedHeight = Math.min(440, 44 + accountsCount * 38 + 56 + 20);
    const anchorX = rect ? Math.round(rect.left) - popoverPadX : 252;
    const anchorY = rect ? Math.round(rect.bottom) : 38;
    multimodalController.toggleAccountMenu(undefined, {
      x: anchorX,
      y: anchorY,
      width: menuWidth + popoverPadX * 2,
      height: estimatedHeight
    });
    return;
  }
  multimodalController.toggleAccountMenu();
}

function onShellDocumentClick(event) {
  if(!usesNativeAccountPopover.value || !snap.value.accountMenuOpen) return;
  const target = event.target;
  if(target instanceof Node && accountBtnRef.value?.contains(target)) {
    return;
  }
  multimodalController.closeAccountMenu();
}

function onShellDocumentKeyDown(event) {
  if(!usesNativeAccountPopover.value || !snap.value.accountMenuOpen) return;
  if(event.key === 'Escape') {
    multimodalController.closeAccountMenu();
  }
}

onMounted(() => {
  document.addEventListener('click', onShellDocumentClick);
  document.addEventListener('keydown', onShellDocumentKeyDown);
});

onBeforeUnmount(() => {
  document.removeEventListener('click', onShellDocumentClick);
  document.removeEventListener('keydown', onShellDocumentKeyDown);
});

function minimizeWindow() {
  getElectronWindowControls()?.minimize?.();
}

function toggleMaximize() {
  getElectronWindowControls()?.toggleMaximize?.();
}

function closeWindow() {
  getElectronWindowControls()?.close?.();
}

function toggleBridge() {
  multimodalController.toggleBridge();
}

function openCompanionWindow() {
  multimodalController.openCompanionWindow(activeMode.value);
}

function openBridge() {
  multimodalController.openBridge();
}

function quickShareToService() {
  const text = (quickInputRef.value?.value || '').trim();
  if(!text) return;
  void multimodalController.share({
    source: 'telegram',
    target: activeMode.value,
    text,
    openIntent: true
  });
  if(quickInputRef.value) quickInputRef.value.value = '';
}

function quickShareToTelegram() {
  const text = (quickInputRef.value?.value || '').trim();
  if(!text) return;
  void multimodalController.share({
    source: activeMode.value,
    target: 'telegram',
    text,
    switchTab: true
  });
  if(quickInputRef.value) quickInputRef.value.value = '';
}
</script>

<template lang="pug">
header#ugram-multimodal-bar.ugram-multimodal-bar(role="banner")
  nav.ugram-multimodal-tabs(
    ref="tabsNavRef"
    role="tablist"
    aria-label="Workspaces"
    :class="{'is-reordering': dragUi.active}"
  )
    button.ugram-multimodal-tab(
      v-for="mode in orderedModes"
      :key="mode.id"
      type="button"
      :class="[`ugram-multimodal-tab--${mode.id}`, {'is-active': activeMode === mode.id, 'is-dragging': dragUi.active && !dragUi.settling && dragUi.draggingId === mode.id, 'is-settling': dragUi.settling && dragUi.draggingId === mode.id}]"
      :style="tabStyle(mode.id)"
      :data-ugram-mode="mode.id"
      role="tab"
      :aria-selected="activeMode === mode.id ? 'true' : 'false'"
      :title="`${mode.label} (${mode.shortcut})`"
      @pointerdown="onTabPointerDown(mode.id, $event)"
      @click="switchMode(mode.id)"
    )
      svg.ugram-multimodal-icon(
        :class="`ugram-multimodal-icon--${mode.id}`"
        viewBox="0 0 24 24"
        width="16"
        height="16"
        aria-hidden="true"
      )
        path(:d="PLATFORM_PATHS[mode.id]" fill="currentColor")
      span.ugram-multimodal-tab__label {{ mode.label }}
      span.ugram-multimodal-tab__badge(:hidden="tabUnread(mode.id) <= 0") {{ formatBadge(tabUnread(mode.id)) }}

  .ugram-multimodal-middle
    button#ugram-account-switcher-btn.ugram-multimodal-account-btn(
      ref="accountBtnRef"
      type="button"
      :class="{'is-active': snap.accountMenuOpen}"
      :title="accountTitle"
      data-ugram-account-switcher=""
      aria-haspopup="menu"
      :aria-expanded="snap.accountMenuOpen ? 'true' : 'false'"
      @click.stop="toggleAccountMenu"
    )
      svg.ugram-multimodal-icon.ugram-multimodal-icon--user(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
        path(d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
        circle(cx="12" cy="7" r="4" fill="none" stroke="currentColor" stroke-width="2")
      span.ugram-multimodal-account-btn__label {{ accountLabel }}
      span.ugram-multimodal-account-btn__count(:hidden="activeAccounts.length <= 1") {{ activeAccounts.length }}
      svg.ugram-multimodal-icon.ugram-multimodal-icon--chevron(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
        path(d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")

    .ugram-multimodal-nav(:hidden="!isExternal")
      button.ugram-multimodal-nav-btn(
        type="button"
        title="Back"
        data-ugram-nav="back"
        aria-label="Back"
        :disabled="backDisabled"
        @click="goBack"
      )
        svg.ugram-multimodal-icon.ugram-multimodal-icon--back(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
          path(d="M15 18l-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
      button.ugram-multimodal-nav-btn(
        type="button"
        title="Forward"
        data-ugram-nav="forward"
        aria-label="Forward"
        :disabled="forwardDisabled"
        @click="goForward"
      )
        svg.ugram-multimodal-icon.ugram-multimodal-icon--forward(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
          path(d="M9 18l6-6-6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
      button.ugram-multimodal-nav-btn(
        type="button"
        title="Reload"
        data-ugram-nav="reload"
        aria-label="Reload"
        @click="reload()"
      )
        svg.ugram-multimodal-icon.ugram-multimodal-icon--reload(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
          path(d="M21 12a9 9 0 1 1-2.64-6.36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round")
          path(d="M21 3v6h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
      button.ugram-multimodal-nav-btn(
        type="button"
        title="Open in Browser"
        data-ugram-nav="open-external"
        aria-label="Open in Browser"
        @click="openExternalView()"
      )
        svg.ugram-multimodal-icon.ugram-multimodal-icon--external(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
          path(d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
          path(d="M15 3h6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
          path(d="M10 14L21 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
      span.ugram-multimodal-url-pill(:title="urlTitle") {{ urlText }}

    .ugram-multimodal-drag-spacer(
      data-ugram-window-drag-region=""
      @dblclick="toggleMaximize"
    )

  .ugram-multimodal-right
    button#ugram-bridge-toggle-btn.ugram-multimodal-bridge-btn(
      type="button"
      data-ugram-bridge-toggle=""
      :class="{'is-active': snap.bridgeOpen, 'is-live': isAutomationLive}"
      :title="automationButtonTitle"
      :aria-expanded="snap.bridgeOpen ? 'true' : 'false'"
      @click="toggleBridge"
    )
      span.ugram-multimodal-bridge-btn__dot(
        v-if="isAutomationLive"
        :class="{'is-pending': pendingJobCount > 0}"
        aria-hidden="true"
      )
      svg.ugram-multimodal-icon.ugram-multimodal-icon--automation(viewBox="0 0 24 24" width="16" height="16" aria-hidden="true")
        path(d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round")
      span.ugram-multimodal-bridge-btn__label Automations
      span.ugram-multimodal-bridge-btn__badge(
        data-automation-active-count=""
        :hidden="activeRuleCount <= 0"
      ) {{ formatBadge(activeRuleCount) }}
      span.ugram-multimodal-bridge-btn__pending(
        v-if="pendingJobCount > 0"
        data-automation-pending-count=""
      ) {{ formatBadge(pendingJobCount) }}
    div#ugram-multimodal-window-controls-slot.ugram-multimodal-window-controls-slot
      div#ugram-window-controls.ugram-window-controls(
        v-if="showShellWindowControls"
        role="group"
        aria-label="Window controls"
        :data-ugram-window-platform="windowControlsPlatform"
        data-ugram-shell-ready="true"
      )
        button.ugram-window-controls__control.ugram-window-controls__control--minimize(
          type="button"
          title="Minimize"
          aria-label="Minimize"
          data-ugram-window-action="minimize"
          @click="minimizeWindow"
        )
          svg(viewBox="0 0 12 12" width="12" height="12" aria-hidden="true")
            path(d="M2 6h8" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round")
        button.ugram-window-controls__control.ugram-window-controls__control--maximize(
          type="button"
          title="Maximize"
          aria-label="Maximize"
          data-ugram-window-action="maximize"
          @click="toggleMaximize"
        )
          svg(viewBox="0 0 12 12" width="12" height="12" aria-hidden="true")
            path(d="M2.5 2.5h7v7h-7z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round")
        button.ugram-window-controls__control.ugram-window-controls__control--close(
          type="button"
          title="Close"
          aria-label="Close"
          data-ugram-window-action="close"
          @click="closeWindow"
        )
          svg(viewBox="0 0 12 12" width="12" height="12" aria-hidden="true")
            path(d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round")

section#ugram-service-viewport.ugram-service-viewport(
  :hidden="viewportHidden"
  :data-mode="viewportMode"
)
  .ugram-service-placeholder(v-if="showElectronPlaceholder")
    svg.ugram-multimodal-icon(
      :class="`ugram-multimodal-icon--${activeMode}`"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      aria-hidden="true"
    )
      path(:d="PLATFORM_PATHS[activeMode]" fill="currentColor")
    h2.ugram-service-placeholder__title {{ activeViewInfo.loading ? `Connecting to ${activeMeta.label}…` : `${activeMeta.label} Workspace` }}
    p.ugram-service-placeholder__subtitle {{ activeViewInfo.url || activeMeta.url }}
    .ugram-service-placeholder__actions
      button.ugram-bridge-btn.ugram-bridge-btn--subtle(type="button" @click="reload(activeMode)")
        span Reload
      button.ugram-bridge-btn.ugram-bridge-btn--subtle(type="button" @click="openExternalView(activeMode)")
        span Open in Browser

  .ugram-companion-workspace(v-else-if="showWebCompanion")
    .ugram-companion-card
      .ugram-companion-card__header
        svg.ugram-multimodal-icon(
          :class="`ugram-multimodal-icon--${activeMode}`"
          viewBox="0 0 24 24"
          width="16"
          height="16"
          aria-hidden="true"
        )
          path(:d="PLATFORM_PATHS[activeMode]" fill="currentColor")
        div
          h2.ugram-companion-card__title {{ activeMeta.label }} Companion Workspace
          p.ugram-companion-card__desc Browser mode opens a dedicated companion window and bridges messages directly with Telegram.

      .ugram-companion-card__launch
        button.ugram-bridge-btn.ugram-bridge-btn--primary(
          type="button"
          :class="`ugram-bridge-btn--${activeMode}`"
          :data-companion-open="activeMode"
          @click="openCompanionWindow"
        )
          span Open {{ activeMeta.label }} Window
        button.ugram-bridge-btn.ugram-bridge-btn--subtle(
          type="button"
          @click="openBridge"
        )
          span Open Share Bridge

      .ugram-companion-card__compose
        textarea.ugram-bridge-composer__textarea(
          ref="quickInputRef"
          rows="3"
          :placeholder="`Quick compose for ${activeMeta.label} or bridge back to Telegram…`"
        )
        .ugram-companion-card__compose-actions
          button.ugram-bridge-btn.ugram-bridge-btn--target(
            type="button"
            :class="`ugram-bridge-btn--${activeMode}`"
            @click="quickShareToService"
          )
            span Share to {{ activeMeta.label }}
          button.ugram-bridge-btn.ugram-bridge-btn--target.ugram-bridge-btn--telegram(
            type="button"
            @click="quickShareToTelegram"
          )
            span Send to Telegram

      .ugram-companion-card__feed
        h3.ugram-bridge-feed-section__heading Live Share Bridge Feed
        .ugram-bridge-feed.ugram-companion-live-feed
          p.ugram-bridge-feed__empty(v-if="companionFeed.length === 0") No shared items yet. Share a Telegram message or compose above.
          article.ugram-bridge-card(
            v-for="item in companionFeed"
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

AccountMenu(v-if="!usesNativeAccountPopover" :snap="snap" :anchor-el="accountBtnRef")
BridgeDrawer(:snap="snap")

div#ugram-multimodal-toast.ugram-multimodal-toast(
  role="status"
  aria-live="polite"
  :hidden="!hasToast"
  :data-kind="toastKind"
) {{ toastMessage }}
</template>
