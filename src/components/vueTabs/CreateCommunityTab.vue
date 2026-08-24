<script setup>import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import AvatarEdit from '@components/avatarEdit';
import { createAdapterLifecycle, createI18nAdapter } from '@/vue/adapters';
import { createCommunityCreateController } from '@components/vueTabs/communityManagementModel';
const props = defineProps({
    tab: { type: Object, required: true },
    payload: { type: Object, required: true },
    managers: { type: Object, required: true },
    bridge: { type: Object, required: true },
    navigation: { type: Object, required: true },
    notify: { type: Function, required: false }
});
const lifecycle = createAdapterLifecycle();
const i18nAdapter = createI18nAdapter();
const languageVersion = ref(0);
const title = ref('');
const mode = ref('all');
const sourceVisibility = ref('visible');
const hasAvatarPreview = ref(false);
const uploadAvatar = ref();
const avatarHost = ref();
const sourceHost = ref();
const modeRadioName = `community-mode-${Math.random().toString(36).slice(2)}`;
let avatarCleanup;
let sourceCleanup;
let controller;
function t(key) {
    languageVersion.value;
    return i18nAdapter.t(key);
}
function notify(key) {
    if (props.notify) {
        props.notify(key);
        return;
    }
    void import('@components/toast').then(({ toastNew }) => toastNew({ langPackKey: key }));
}
function renderAvatarEditor() {
    avatarCleanup === null || avatarCleanup === void 0 ? void 0 : avatarCleanup();
    if (!avatarHost.value)
        return;
    avatarCleanup = props.bridge.renderAvatarEditor({
        target: avatarHost.value,
        avatarEdit,
        peerId: props.payload.peerId,
        title: title.value || t('Community.Title'),
        hasPreview: hasAvatarPreview.value
    });
}
function renderSourcePeer() {
    sourceCleanup === null || sourceCleanup === void 0 ? void 0 : sourceCleanup();
    if (!sourceHost.value)
        return;
    sourceCleanup = props.bridge.renderPeerList({
        target: sourceHost.value,
        props: {
            items: [props.payload.peerId],
            middleware: props.tab.middleware,
            getPeerId: (peerId) => peerId,
            onClick: openVisibility
        }
    });
}
function openVisibility() {
    var _a, _b;
    const options = {
        peerId: props.payload.peerId,
        initialVisibility: sourceVisibility.value,
        onSave: (next) => {
            sourceVisibility.value = next;
        }
    };
    void ((_b = (_a = props.navigation).openCommunityChatSettings) === null || _b === void 0 ? void 0 : _b.call(_a, options));
}
function submit() {
    if (!controller)
        return;
    const draft = {
        title: title.value,
        visibility: sourceVisibility.value,
        mode: mode.value,
        hasAvatarPreview: hasAvatarPreview.value
    };
    void controller.submit(draft, uploadAvatar.value);
}
const avatarEdit = new AvatarEdit((payload) => {
    uploadAvatar.value = payload;
    hasAvatarPreview.value = true;
});
i18nAdapter.subscribe(() => {
    languageVersion.value++;
}, lifecycle);
watch([title, hasAvatarPreview], renderAvatarEditor);
onMounted(() => {
    controller = createCommunityCreateController({
        peerId: props.payload.peerId,
        managers: Object.assign(Object.assign({}, props.managers.appCommunitiesManager), { appChatsManager: props.managers.appChatsManager }),
        isAlive: () => props.tab.middleware(),
        openEditCommunity: (communityId) => { var _a, _b; return (_b = (_a = props.navigation).openEditCommunity) === null || _b === void 0 ? void 0 : _b.call(_a, communityId); },
        createEditCommunityTab: props.navigation.createEditCommunityTab,
        sliceToEditChat: props.navigation.sliceToEditChat,
        notify,
        onError: (error) => console.error('create community error', error)
    });
    renderAvatarEditor();
    renderSourcePeer();
});
onBeforeUnmount(() => {
    avatarCleanup === null || avatarCleanup === void 0 ? void 0 : avatarCleanup();
    sourceCleanup === null || sourceCleanup === void 0 ? void 0 : sourceCleanup();
    avatarEdit.clear();
    controller === null || controller === void 0 ? void 0 : controller.dispose();
    lifecycle.dispose();
});</script>

<template lang="pug">
div.community-create-tab(data-testid="community-create-tab")
  .community-create-hero(ref="avatarHost" data-testid="community-create-avatar")
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-content
        .input-wrapper
          label.input-field-label(for="community-name") {{ t('Community.Name') }}
          input#community-name.input-field-input(
            name="community-name"
            type="text"
            maxlength="128"
            required
            v-model="title"
            data-testid="community-create-name"
          )
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.WhoCanAddChats') }}
      .sidebar-left-section-content(role="radiogroup" :aria-label="t('Community.WhoCanAddChats')")
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="modeRadioName"
            value="all"
            v-model="mode"
            data-testid="community-create-mode-all"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.AllMembers') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.AllMembersInfo') }}
        label.row.row-clickable.hover-effect.row-with-padding
          input(
            type="radio"
            :name="modeRadioName"
            value="admins"
            v-model="mode"
            data-testid="community-create-mode-admins"
          )
          .row-title-row.row-row
            .row-title {{ t('Community.OnlyAdmins') }}
        .sidebar-left-section-caption.sidebar-left-section-content {{ t('Community.OnlyAdminsInfo') }}
  section.sidebar-left-section-container
    .sidebar-left-section
      .sidebar-left-section-name {{ t('Community.ChatsCount', [1]) }}
      .sidebar-left-section-content
        div(ref="sourceHost" data-testid="community-create-source")
  button.btn-primary(type="button" :disabled="!title.trim() || controller?.isSubmitting()" data-testid="community-create-submit" @click="submit")
    | {{ t('Community.Create') }}
</template>
