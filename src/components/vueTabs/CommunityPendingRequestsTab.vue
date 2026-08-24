<script setup>var __awaiter = (this && this.__awaiter) || function(thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function(resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch(e) { reject(e); } }
        function rejected(value) { try { step(generator['throw'](value)); } catch(e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import {computed, nextTick, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {createCommunityPendingRequestsController} from '@components/vueTabs/communityManagementModel';
import styles from '@components/communities/communityManagement.module.scss';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    bridge: {type: Object, required: true},
    navigation: {type: Object, required: true},
    initialCommunity: {type: Object, required: false},
    initialState: {type: Object, required: false},
    confirmAll: {type: Function, required: false},
    notify: {type: Function, required: false}
});
const lifecycle = createAdapterLifecycle();
const communitySource = useCommunities({communityId: () => props.payload.communityId});
const i18nAdapter = createI18nAdapter();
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
const rowsHost = ref();
const loadMoreSentinel = ref();
const controller = ref();
const rowCleanups = [];
let observer;
const totalCount = computed(() => { var _a; return ((_a = snapshot.value.state) === null || _a === void 0 ? void 0 : _a.totalCount) || snapshot.value.visibleRequests.length; });
function t(key, args) {
    languageVersion.value;
    return i18nAdapter.t(key, args);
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
function confirmAll(reject, count) {
    return __awaiter(this, void 0, void 0, function* () {
        if(props.confirmAll)
            return props.confirmAll(reject, count);
        try {
            const {default: confirmationPopup} = yield import('@components/confirmationPopup');
            yield confirmationPopup({
                titleLangKey: reject ? 'Community.DeclineAllRequests' : 'Community.AddAllRequests',
                descriptionLangKey: reject ? 'Community.DeclineAllRequestsConfirm' : 'Community.AddAllRequestsConfirm',
                descriptionLangArgs: [count],
                button: {
                    langKey: reject ? 'Decline' : 'Add',
                    isDanger: reject
                }
            });
            return true;
        }
        catch(_a) {
            return false;
        }
    });
}
function showError(error, request) {
    return __awaiter(this, void 0, void 0, function* () {
        const {showCommunityRequestError} = yield import('@components/communities/communityPendingRequest');
        yield showCommunityRequestError({
            error,
            managers: props.tab.managers,
            peerId: request ? getPeerId(request.peer) : undefined
        });
    });
}
function renderRows() {
    rowCleanups.splice(0).forEach((cleanup) => cleanup());
    if(!rowsHost.value || !controller.value)
        return;
    snapshot.value.visibleRequests.forEach((request) => {
        const target = document.createElement('div');
        target.dataset.testid = 'community-pending-request-row';
        rowsHost.value.append(target);
        rowCleanups.push(props.bridge.renderPendingRequest({
            target,
            request,
            disabled: snapshot.value.bulkWorking,
            onApply: controller.value.stage
        }));
    });
}
function updateScrollableClass() {
    var _a;
    props.tab.scrollable.container.classList.toggle(styles.bulkActionsScrollable, !!((_a = snapshot.value.state) === null || _a === void 0 ? void 0 : _a.loaded) && totalCount.value > 0);
}
function openSettings() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openEditCommunity) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.communityId));
}
function onIntersect(entries) {
    var _a;
    if(entries.some((entry) => entry.isIntersecting))
        void ((_a = controller.value) === null || _a === void 0 ? void 0 : _a.loadMore());
}
watch(() => snapshot.value.visibleRequests, () => __awaiter(void 0, void 0, void 0, function* () {
    yield nextTick();
    renderRows();
    updateScrollableClass();
}), {deep: true});
watch(() => { var _a, _b; return [(_a = snapshot.value.state) === null || _a === void 0 ? void 0 : _a.nextOffset, (_b = snapshot.value.state) === null || _b === void 0 ? void 0 : _b.loaded]; }, () => {
    var _a;
    observer === null || observer === void 0 ? void 0 : observer.disconnect();
    if(!loadMoreSentinel.value || !((_a = snapshot.value.state) === null || _a === void 0 ? void 0 : _a.nextOffset) || !window.IntersectionObserver)
        return;
    observer = new IntersectionObserver(onIntersect, {
        root: props.tab.scrollable.container,
        rootMargin: '200px 0px'
    });
    observer.observe(loadMoreSentinel.value);
});
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
onMounted(() => __awaiter(void 0, void 0, void 0, function* () {
    const nextController = createCommunityPendingRequestsController({
        communityId: props.payload.communityId,
        managers: Object.assign(Object.assign({}, props.managers.appCommunitiesManager), {appChatsManager: props.managers.appChatsManager}),
        initialCommunity: props.initialCommunity || communitySource.community.value,
        initialState: props.initialState || communitySource.requests.value,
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
        yield nextController.start();
    }
    catch(_a) { }
    renderRows();
    updateScrollableClass();
}));
onBeforeUnmount(() => {
    var _a;
    observer === null || observer === void 0 ? void 0 : observer.disconnect();
    rowCleanups.splice(0).forEach((cleanup) => cleanup());
    props.tab.scrollable.container.classList.remove(styles.bulkActionsScrollable);
    (_a = controller.value) === null || _a === void 0 ? void 0 : _a.dispose();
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
