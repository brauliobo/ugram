<script setup>import {computed, onBeforeUnmount, onMounted, ref, watch} from 'vue';
import {createAdapterLifecycle, createI18nAdapter} from '@/vue/adapters';
import useCommunities from '@/vue/composables/useCommunities';
import {createAddGroupController, getCommunityPeerPresentation} from '@components/vueTabs/communityManagementModel';
const props = defineProps({
    tab: {type: Object, required: true},
    payload: {type: Object, required: true},
    managers: {type: Object, required: true},
    bridge: {type: Object, required: true},
    navigation: {type: Object, required: true},
    peer: {type: Object, required: false}
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const avatarHost = ref();
const communitiesHost = ref();
const snapshot = ref({
    communities: [],
    isLoading: true,
    isReady: false
});
const presentation = computed(() => getCommunityPeerPresentation(props.peer));
const {joinedCommunities} = useCommunities();
let avatarCleanup;
let communitiesCleanup;
let controller;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function renderAvatar() {
    avatarCleanup === null || avatarCleanup === void 0 ? void 0 : avatarCleanup();
    if(!avatarHost.value)
        return;
    avatarCleanup = props.bridge.renderAvatar({
        target: avatarHost.value,
        peerId: props.payload.peerId,
        title: t('Community.Title'),
        size: 90
    });
}
function renderCommunities() {
    communitiesCleanup === null || communitiesCleanup === void 0 ? void 0 : communitiesCleanup();
    if(!communitiesHost.value || !snapshot.value.isReady)
        return;
    communitiesCleanup = props.bridge.renderCommunityList({
        target: communitiesHost.value,
        communities: snapshot.value.communities,
        middleware: props.tab.middleware,
        onClick: (community) => {
            var _a, _b;
            void ((_b = (_a = props.navigation).openCommunityChatSettings) === null || _b === void 0 ? void 0 : _b.call(_a, {
                communityId: community.id.toChatId(),
                peerId: props.payload.peerId,
                mode: 'add',
                initialVisibility: 'visible',
                returnToEditChat: true
            }));
        }
    });
}
function openCreate() {
    var _a, _b;
    void ((_b = (_a = props.navigation).openCreateCommunity) === null || _b === void 0 ? void 0 : _b.call(_a, props.payload.peerId));
}
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
watch(presentation, (next) => {
    props.tab.title.replaceChildren(document.createTextNode(t(next.titleKey)));
    renderAvatar();
}, {immediate: true});
watch([communitiesHost, () => snapshot.value.isReady, () => snapshot.value.communities], renderCommunities, {deep: true, flush: 'post'});
watch(joinedCommunities, (communities) => {
    if(communities)
        snapshot.value = {communities, isLoading: false, isReady: true};
});
onMounted(() => {
    controller = createAddGroupController({
        managers: props.managers.appCommunitiesManager,
        profileManager: props.managers.appProfileManager
    });
    lifecycle.onDispose(controller.subscribe((next) => {
        snapshot.value = next;
    }));
    void controller.load().catch((error) => console.error('load joined communities error', error));
    renderAvatar();
});
onBeforeUnmount(() => {
    avatarCleanup === null || avatarCleanup === void 0 ? void 0 : avatarCleanup();
    communitiesCleanup === null || communitiesCleanup === void 0 ? void 0 : communitiesCleanup();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    lifecycle.dispose();
});
</script>

<template lang="pug">
div.community-add-group-tab(data-testid="community-add-group-tab" :data-ready="snapshot.isReady ? 'true' : 'false'")
  .community-add-group-header
    div(ref="avatarHost" data-testid="community-add-group-avatar")
    h2 {{ t('Community.Title') }}
    p {{ t(presentation.descriptionKey) }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        button.row.row-clickable.hover-effect.row-with-padding(
          type="button"
          data-testid="community-add-group-create"
          @click="openCreate"
        )
          span.row-icon.tgico.tgico-newgroup(aria-hidden="true")
          .row-title-row.row-row
            .row-title {{ t('Community.Create') }}
  section.sidebar-left-section-container(v-if="snapshot.isReady")
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.AddExisting') }}
      .sidebar-left-section-content
        div(ref="communitiesHost" data-testid="community-add-group-list")
        .community-empty(v-if="!snapshot.communities.length") {{ t('Community.NoCommunities') }}
</template>
