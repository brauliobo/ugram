<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import usePeers from '@/vue/composables/usePeers';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import DsButton from '@/vue/common/DsButton.vue';
import DsSection from '@/vue/common/DsSection.vue';
import DsSectionHeader from '@/vue/common/DsSectionHeader.vue';
import DsStack from '@/vue/common/DsStack.vue';
import DsStateBlock from '@/vue/common/DsStateBlock.vue';
import CommunityPendingRequestRow from '@components/vueTabs/CommunityPendingRequestRow.vue';
import {createCommunityPendingRequestsController} from '@components/vueTabs/communityManagementModel';
import showCommunityPendingRequestUndo from '@components/communities/communityPendingRequestUndo';
import showCommunityRequestError from '@components/communities/communityPendingRequestError';
import {getCommunityPeerParticipantsCount} from '@components/communities/communityPeerStatus';
import {isCommunityRequestPrivate} from '@components/communities/communityRequestNavigation';
import showCommunityPrivateChat from '@components/popups/communityPrivateChat';

const BULK_ACTIONS_SCROLLABLE_CLASS = 'community-pending-bulk-actions-scrollable';

const props = defineProps({
  tab: {type: Object, required: true},
  payload: {type: Object, required: true},
  managers: {type: Object, required: true},
  navigation: {type: Object, required: true},
  initialCommunity: {type: Object, required: false},
  initialState: {type: Object, required: false},
  confirmAll: {type: Function, required: false},
  notify: {type: Function, required: false},
  openRequest: {type: Function, required: false},
  peersAdapter: {type: Object, required: false},
  showUndo: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const communitySource = useCommunities({communityId: () => props.payload.communityId});
const {adapter: peersAdapter} = usePeers({adapter: props.peersAdapter});
const i18n = createI18nAdapter();
const languageVersion = ref(0);
const snapshot = ref({
  visibleRequests: [],
  loading: true,
  loadingMore: false,
  loadFailed: false,
  bulkWorking: false,
  retrying: false,
  onlyAdminsCanAdd: false
});
const loadMoreSentinel = ref();
const controller = ref();
let observer;

const totalCount = computed(() => snapshot.value.state?.totalCount ?? snapshot.value.visibleRequests.length);
const hasBulkActions = computed(() => !!snapshot.value.state?.loaded && totalCount.value > 0);

function t(key, args) {
  languageVersion.value;
  return i18n.t(key, args);
}

function notify(key) {
  if(props.notify) {
    props.notify(key);
    return;
  }
  void import('@components/toast').then(({toastNew}) => toastNew({
    langPackKey: key,
    langPackArguments: key === 'Community.RequestsDeclined' || key === 'Community.RequestsAdded' ? [totalCount.value] : undefined
  }));
}

async function confirmAll(reject, count) {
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

async function showError(error, request) {
  await showCommunityRequestError({
    error,
    managers: props.tab.managers,
    peerId: request ? getPeerId(request.peer) : undefined
  });
}

function openSettings() {
  void props.navigation.openEditCommunity?.(props.payload.communityId);
}

function openRequest(request) {
  if(props.openRequest) {
    props.openRequest(request);
    return;
  }
  const peerId = getPeerId(request.peer);
  const requestedByPeerId = request.requested_by.toPeerId(false);
  showCommunityPrivateChat({
    peerId,
    requestedByPeerId: peersAdapter.getPeer(requestedByPeerId) ? requestedByPeerId : undefined,
    memberCount: getCommunityPeerParticipantsCount(peersAdapter.getPeer(peerId)),
    canOpenChat: !isCommunityRequestPrivate(request)
  });
}

function onIntersect(entries) {
  if(entries.some((entry) => entry.isIntersecting)) void controller.value?.loadMore();
}

function updateObserver() {
  observer?.disconnect();
  if(!loadMoreSentinel.value || !snapshot.value.state?.nextOffset || !window.IntersectionObserver) return;
  observer = new IntersectionObserver(onIntersect, {
    root: props.tab.scrollable.container,
    rootMargin: '200px 0px'
  });
  observer.observe(loadMoreSentinel.value);
}

function updateScrollableClass() {
  props.tab.scrollable.container.classList.toggle(BULK_ACTIONS_SCROLLABLE_CLASS, hasBulkActions.value);
}

watch([() => snapshot.value.state?.nextOffset, () => snapshot.value.state?.loaded], updateObserver, {flush: 'post'});
watch(hasBulkActions, updateScrollableClass, {flush: 'post'});
i18n.subscribe(() => languageVersion.value++, lifecycle);
onMounted(async() => {
  const nextController = createCommunityPendingRequestsController({
    communityId: props.payload.communityId,
    managers: {
      ...props.managers.appCommunitiesManager,
      appChatsManager: props.managers.appChatsManager
    },
    initialCommunity: props.initialCommunity || communitySource.community.value,
    initialState: props.initialState || communitySource.requests.value,
    confirmAll,
    showUndo: props.showUndo || showCommunityPendingRequestUndo,
    showError,
    notify,
    close: () => props.tab.close()
  });
  controller.value = nextController;
  lifecycle.onDispose(nextController.subscribe((next) => snapshot.value = next));
  try {
    await nextController.start();
  } catch{}
  updateObserver();
  updateScrollableClass();
});
onBeforeUnmount(() => {
  observer?.disconnect();
  props.tab.scrollable.container.classList.remove(BULK_ACTIONS_SCROLLABLE_CLASS);
  controller.value?.dispose();
  lifecycle.dispose();
});
</script>

<template lang="pug">
DsStack.community-pending-requests-tab(
  gap="sm"
  data-testid="community-pending-requests-tab"
  :data-ready="snapshot.state?.loaded ? 'true' : 'false'"
)
  DsSection(v-if="snapshot.loadFailed && !snapshot.state?.loaded" variant="card" :padded="false")
    DsStateBlock(
      kind="error"
      :message="t('Community.RequestsLoadFailed')"
      :action-label="t('Community.Retry')"
      action-test-id="community-pending-retry"
      @action="!snapshot.retrying && controller?.retry()"
    )
  DsSection(
    v-if="snapshot.state?.loaded"
    variant="card"
    :padded="false"
    gap="xs"
  )
    DsSectionHeader(
      v-if="snapshot.visibleRequests.length"
      :title="t('Community.PendingRequestsCount', [totalCount])"
    )
    p.community-pending-caption(v-if="snapshot.onlyAdminsCanAdd")
      | {{ t('Community.PendingRequestsInfo') }}
      | {{ ' ' }}
      button.community-caption-action(type="button" data-testid="community-pending-settings" @click="openSettings") {{ t('Community.ChangeSettings') }}
    DsStack(gap="none" data-testid="community-pending-rows")
      CommunityPendingRequestRow(
        v-for="request in snapshot.visibleRequests"
        :key="getPeerId(request.peer)"
        :request="request"
        :disabled="snapshot.bulkWorking"
        :middleware="tab.middleware"
        :peers-adapter="peersAdapter"
        @activate="openRequest"
        @apply="controller?.stage"
      )
      DsStateBlock(
        v-if="!snapshot.visibleRequests.length"
        kind="empty"
        compact
        :message="t('Community.NoPendingRequests')"
      )
      .community-load-more-sentinel(ref="loadMoreSentinel" aria-hidden="true")
  Teleport(:to="tab.container")
    DsStack.community-sticky-bulk-actions(
      v-if="hasBulkActions"
      direction="row"
      gap="sm"
      data-testid="community-pending-bulk-actions"
    )
      DsButton.community-bulk-action.community-bulk-action-uppercase.text-bold(
        variant="danger"
        size="md"
        :disabled="snapshot.bulkWorking"
        test-id="community-pending-decline-all"
        @click="controller?.applyAll(true)"
      ) {{ t('Community.DeclineAll') }}
      DsButton.community-bulk-action(
        variant="primary"
        size="md"
        :disabled="snapshot.bulkWorking"
        test-id="community-pending-add-all"
        @click="controller?.applyAll(false)"
      ) {{ t('Community.AddAll') }}
</template>

<style scoped>
.community-pending-requests-tab {
  min-height: 100%;
}

.community-pending-caption {
  margin: 0;
  padding: var(--ds-space-2) var(--ds-space-4);
  color: var(--secondary-text-color);
  font-size: var(--ds-text-sm);
  line-height: var(--ds-leading-normal);
}

.community-caption-action {
  padding: 0;
  border: 0;
  background: none;
  color: var(--primary-color);
  font: inherit;
  cursor: pointer;
}

.community-load-more-sentinel {
  height: var(--ds-space-px);
}

.community-sticky-bulk-actions {
  position: absolute;
  z-index: 1;
  bottom: 0;
  inset-inline: 0;
  padding: var(--ds-space-3);
  border-top: var(--ds-border);
  background: var(--surface-color);
}

.community-bulk-action {
  flex: 1;
  justify-content: center;
}

.community-bulk-action-uppercase {
  text-transform: uppercase;
}

:global(.community-pending-bulk-actions-scrollable) {
  bottom: calc(var(--ds-space-13-5) + var(--ds-space-6) + var(--ds-space-px));
  height: auto;
}
</style>
