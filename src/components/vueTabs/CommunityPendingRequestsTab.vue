<script setup>
import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import usePeers from '@/vue/composables/usePeers';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import CommunityPendingRequestRow from '@components/vueTabs/CommunityPendingRequestRow.vue';
import {createCommunityPendingRequestsController} from '@components/vueTabs/communityManagementModel';
import showCommunityPendingRequestUndo from '@components/communities/communityPendingRequestUndo';
import {getCommunityPeerParticipantsCount} from '@components/communities/communityPeerStatus';
import {isCommunityRequestPrivate} from '@components/communities/communityRequestNavigation';
import showCommunityPrivateChat from '@components/popups/communityPrivateChat';
import styles from '@components/communities/communityManagement.module.scss';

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
  const {showCommunityRequestError} = await import('@components/communities/communityPendingRequest');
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
  props.tab.scrollable.container.classList.toggle(styles.bulkActionsScrollable, hasBulkActions.value);
}

watch(() => [snapshot.value.state?.nextOffset, snapshot.value.state?.loaded], updateObserver, {flush: 'post'});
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
      .sidebar-left-section-content(data-testid="community-pending-rows")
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
        .community-empty(v-if="!snapshot.visibleRequests.length") {{ t('Community.NoPendingRequests') }}
        div(ref="loadMoreSentinel" :class="styles.loadMoreSentinel" aria-hidden="true")
  Teleport(:to="tab.container")
    div(v-if="hasBulkActions" :class="styles.stickyBulkActions" data-testid="community-pending-bulk-actions")
      button(:class="[styles.bulkAction, styles.bulkActionUppercase, styles.danger, 'text-bold']" type="button" :disabled="snapshot.bulkWorking" data-testid="community-pending-decline-all" @click="controller?.applyAll(true)")
        | {{ t('Community.DeclineAll') }}
      button(:class="styles.bulkAction" type="button" :disabled="snapshot.bulkWorking" data-testid="community-pending-add-all" @click="controller?.applyAll(false)")
        | {{ t('Community.AddAll') }}
</template>
