<script setup lang="ts">
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import type {Chat} from '@layer';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import type {
  CommunityManagementManagers,
  CommunityManagementTabBridge,
  CommunityNavigation,
  CommunityPendingRequestsController,
  CommunityPendingRequestsPayload,
  CommunityPendingRequestsSnapshot,
  CommunityPendingRequestsState
} from '@components/vueTabs/communityManagementModel';
import {createCommunityPendingRequestsController} from '@components/vueTabs/communityManagementModel';
import type {CommunityManagementBridge} from '@components/vueTabs/communityManagementBridge';
import styles from '@components/communities/communityManagement.module.scss';

const props = defineProps<{
  tab: CommunityManagementTabBridge,
  payload: CommunityPendingRequestsPayload,
  managers: CommunityManagementManagers,
  bridge: CommunityManagementBridge,
  navigation: CommunityNavigation,
  initialCommunity?: Chat.community | Chat.communityForbidden,
  initialState?: CommunityPendingRequestsState,
  confirmAll?: (reject: boolean, count: number) => Promise<boolean>,
  notify?: (key: 'Community.RequestsLoadFailed' | 'Community.RequestsDeclined' | 'Community.RequestsAdded') => void
}>();

const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref<CommunityPendingRequestsSnapshot>({
  visibleRequests: [],
  loading: true,
  loadingMore: false,
  loadFailed: false,
  bulkWorking: false,
  retrying: false,
  onlyAdminsCanAdd: false
});
const rowsHost = ref<HTMLDivElement>();
const loadMoreSentinel = ref<HTMLDivElement>();
const controller = ref<CommunityPendingRequestsController>();
const rowCleanups: Array<() => void> = [];
let observer: IntersectionObserver | undefined;

const totalCount = computed(() => snapshot.value.state?.totalCount || snapshot.value.visibleRequests.length);

function t(key: Parameters<typeof i18nAdapter.t>[0], args?: Parameters<typeof i18nAdapter.t>[1]) {
  languageVersion.value;
  return i18nAdapter.t(key, args);
}

function notify(key: 'Community.RequestsLoadFailed' | 'Community.RequestsDeclined' | 'Community.RequestsAdded') {
  if(props.notify) {
    props.notify(key);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({
    langPackKey: key,
    langPackArguments: key === 'Community.RequestsDeclined' || key === 'Community.RequestsAdded' ? [totalCount.value] : undefined
  }));
}

async function confirmAll(reject: boolean, count: number) {
  if(props.confirmAll) return props.confirmAll(reject, count);
  try {
    const {default: confirmationPopup} = await import('@components/confirmationPopup');
    await confirmationPopup({
      titleLangKey: reject ? 'Community.DeclineAllRequests' : 'Community.AddAllRequests',
      descriptionLangKey: reject ? 'Community.DeclineAllRequestsConfirm' : 'Community.AddAllRequestsConfirm',
      descriptionLangArgs: [count],
      button: {
        langKey: reject ? 'Decline' : 'Add',
        isDanger: reject
      }
    });
    return true;
  } catch{
    return false;
  }
}

async function showError(error: ApiError, request?: Parameters<CommunityManagementBridge['renderPendingRequest']>[0]['request']) {
  const {showCommunityRequestError} = await import('@components/communities/communityPendingRequest');
  await showCommunityRequestError({
    error,
    managers: props.tab.managers,
    peerId: request ? getPeerId(request.peer) : undefined
  });
}

function renderRows() {
  rowCleanups.splice(0).forEach((cleanup) => cleanup());
  if(!rowsHost.value || !controller.value) return;
  snapshot.value.visibleRequests.forEach((request) => {
    const target = document.createElement('div');
    target.dataset.testid = 'community-pending-request-row';
    rowsHost.value!.append(target);
    rowCleanups.push(props.bridge.renderPendingRequest({
      target,
      request,
      disabled: snapshot.value.bulkWorking,
      onApply: controller.value!.stage
    }));
  });
}

function updateScrollableClass() {
  props.tab.scrollable.container.classList.toggle(
    styles.bulkActionsScrollable,
    !!snapshot.value.state?.loaded && totalCount.value > 0
  );
}

function openSettings() {
  void props.navigation.openEditCommunity?.(props.payload.communityId);
}

function onIntersect(entries: IntersectionObserverEntry[]) {
  if(entries.some((entry) => entry.isIntersecting)) void controller.value?.loadMore();
}

watch(() => snapshot.value.visibleRequests, async() => {
  await nextTick();
  renderRows();
  updateScrollableClass();
}, {deep: true});
watch(() => [snapshot.value.state?.nextOffset, snapshot.value.state?.loaded], () => {
  observer?.disconnect();
  if(!loadMoreSentinel.value || !snapshot.value.state?.nextOffset || !window.IntersectionObserver) return;
  observer = new IntersectionObserver(onIntersect, {
    root: props.tab.scrollable.container,
    rootMargin: '200px 0px'
  });
  observer.observe(loadMoreSentinel.value);
});

i18nAdapter.subscribe(() => {
  languageVersion.value++;
}, lifecycle);

onMounted(async() => {
  const nextController = createCommunityPendingRequestsController({
    communityId: props.payload.communityId,
    managers: {
      ...props.managers.appCommunitiesManager,
      appChatsManager: props.managers.appChatsManager
    },
    initialCommunity: props.initialCommunity,
    initialState: props.initialState,
    confirmAll,
    showUndo: props.bridge.showPendingUndo,
    showError,
    notify,
    close: () => props.tab.close()
  });
  controller.value = nextController;
  lifecycle.onDispose(nextController.subscribe((next) => {
    snapshot.value = next;
  }));
  try {
    await nextController.start();
  } catch{}
  renderRows();
  updateScrollableClass();
});

onBeforeUnmount(() => {
  observer?.disconnect();
  rowCleanups.splice(0).forEach((cleanup) => cleanup());
  props.tab.scrollable.container.classList.remove(styles.bulkActionsScrollable);
  controller.value?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-pending-requests-tab(:class="styles.root" data-testid="community-pending-requests-tab" :data-ready="snapshot.state?.loaded ? 'true' : 'false'")
  section.sidebar-left-section-container(v-if="snapshot.loadFailed && !snapshot.state?.loaded")
    .sidebar-left-section
      .community-empty
        | {{ t('Community.RequestsLoadFailed') }}
        button.btn-primary.btn-transparent(type="button" :disabled="snapshot.retrying" data-testid="community-pending-retry" @click="controller?.retry()")
          | {{ t('Community.Retry') }}
  section.sidebar-left-section-container(v-if="snapshot.state?.loaded")
    .sidebar-left-section
      .sidebar-left-section-name(v-if="snapshot.visibleRequests.length") {{ t('Community.PendingRequestsCount', [totalCount]) }}
      .sidebar-left-section-caption.sidebar-left-section-content(v-if="snapshot.onlyAdminsCanAdd")
        | {{ t('Community.PendingRequestsInfo') }}
        | {{ ' ' }}
        button.link-button(type="button" data-testid="community-pending-settings" @click="openSettings") {{ t('Community.ChangeSettings') }}
      .sidebar-left-section-content
        div(ref="rowsHost" data-testid="community-pending-rows")
        .community-empty(v-if="!snapshot.visibleRequests.length") {{ t('Community.NoPendingRequests') }}
        div(ref="loadMoreSentinel" :class="styles.loadMoreSentinel" aria-hidden="true")
  Teleport(:to="tab.content")
    div(v-if="snapshot.state?.loaded && totalCount" :class="styles.stickyBulkActions" data-testid="community-pending-bulk-actions")
      button(:class="[styles.bulkAction, styles.bulkActionUppercase, styles.danger, 'text-bold']" type="button" :disabled="snapshot.bulkWorking" data-testid="community-pending-decline-all" @click="controller?.applyAll(true)")
        | {{ t('Community.DeclineAll') }}
      button(:class="styles.bulkAction" type="button" :disabled="snapshot.bulkWorking" data-testid="community-pending-add-all" @click="controller?.applyAll(false)")
        | {{ t('Community.AddAll') }}
</template>
